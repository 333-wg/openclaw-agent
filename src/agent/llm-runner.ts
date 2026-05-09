import { z } from "zod";
import { analyzeIssue, createBindingUserMessage } from "./tools.js";
import type { AgentWorkflowResult } from "./workflow.js";
import type { AgentRunner } from "../domain/issue-processor.js";
import type { IdentityResolution } from "../domain/identity.js";
import type { JsonObject } from "../types.js";

const triageResultSchema = z.object({
  route: z.enum(["diagnostic", "safety", "human"]),
  issueType: z.enum(["known_install", "recent_known_error", "high_risk", "unknown"]),
  rationale: z.string().min(1).optional()
});

const diagnosticResultSchema = z.object({
  status: z.enum(["resolved", "needs_human"]),
  findings: z.string().min(1),
  suggestedUserMessage: z.string().min(1).optional(),
  staffSummary: z.string().min(1).optional()
});

const safetyResultSchema = z.object({
  decision: z.literal("escalate"),
  riskFlags: z.array(z.string().min(1)).default([]),
  staffSummary: z.string().min(1)
});

const workflowResultSchema = z.object({
  decision: z.enum(["resolved", "escalate"]),
  userMessage: z.string().min(1).optional(),
  staffSummary: z.string().min(1).optional()
});

type TriageResult = z.infer<typeof triageResultSchema>;
type DiagnosticResult = z.infer<typeof diagnosticResultSchema>;
type SafetyResult = z.infer<typeof safetyResultSchema>;
type WorkflowResult = z.infer<typeof workflowResultSchema>;

export interface LlmRunnerConfig {
  provider: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
}

export interface LlmAgentRunnerDependencies {
  fetchImpl?: typeof fetch;
}

export function createLlmAgentRunner(
  config: LlmRunnerConfig,
  fetchImpl: typeof fetch = globalThis.fetch
): AgentRunner {
  if (!fetchImpl) {
    throw new Error("Global fetch is not available in this Node.js runtime");
  }

  return {
    run: async (input) => runMultiAgentWorkflow(config, fetchImpl, input)
  };
}

async function runMultiAgentWorkflow(
  config: LlmRunnerConfig,
  fetchImpl: typeof fetch,
  input: {
    question: string;
    identity: IdentityResolution;
    context: JsonObject;
  }
): Promise<AgentWorkflowResult> {
  if (input.identity.status === "requires_binding") {
    return {
      decision: "need_binding",
      userMessage: createBindingUserMessage()
    };
  }

  const signals = analyzeIssue(input.question, input.context);
  const triage = await runTriageAgent(config, fetchImpl, input, signals);
  const workerResult = await runSpecialistAgent(config, fetchImpl, input, signals, triage);
  const finalResult = await runReporterAgent(config, fetchImpl, input, signals, triage, workerResult);

  return finalResult;
}

async function runTriageAgent(
  config: LlmRunnerConfig,
  fetchImpl: typeof fetch,
  input: WorkflowInput,
  signals: ReturnType<typeof analyzeIssue>
): Promise<TriageResult> {
  return callJsonAgent(config, fetchImpl, {
    agent: "triage_agent",
    system:
      "你是 OpenClaw 支持工作流的分诊 Agent。你只判断问题应交给 diagnostic、safety 或 human，不直接回复用户。必须输出 JSON：route、issueType、rationale。",
    payload: {
      question: input.question,
      identity: input.identity,
      signals,
      context: input.context,
      routingRules: {
        diagnostic: "低风险安装、启动、已知错误排查。",
        safety: "高风险、权限修改、生产变更、登录服务器、执行命令。",
        human: "证据不足或无法安全自动处理。"
      }
    },
    schema: triageResultSchema
  });
}

async function runSpecialistAgent(
  config: LlmRunnerConfig,
  fetchImpl: typeof fetch,
  input: WorkflowInput,
  signals: ReturnType<typeof analyzeIssue>,
  triage: TriageResult
): Promise<SpecialistResult> {
  if (signals.issueType === "high_risk" || triage.route === "safety") {
    const safety = await callJsonAgent(config, fetchImpl, {
      agent: "safety_agent",
      system:
        "你是 OpenClaw 支持工作流的安全 Agent。你只评估风险并给工作人员摘要。高风险、权限修改、生产变更必须 escalate。必须输出 JSON：decision、riskFlags、staffSummary。",
      payload: {
        question: input.question,
        identity: input.identity,
        signals,
        triage_agent: triage,
        context: input.context
      },
      schema: safetyResultSchema
    });

    return {
      agent: "safety_agent",
      result: safety
    };
  }

  if (triage.route === "human") {
    return {
      agent: "human_handoff",
      result: {
        decision: "escalate",
        riskFlags: ["insufficient_evidence"],
        staffSummary: "Agent 证据不足，需要工作人员处理。"
      }
    };
  }

  const diagnostic = await callJsonAgent(config, fetchImpl, {
    agent: "diagnostic_agent",
    system:
      "你是 OpenClaw 支持工作流的诊断 Agent。你只基于给定上下文做低风险排查，不处理高风险操作，不编造上下文。必须输出 JSON：status、findings、suggestedUserMessage、staffSummary。",
    payload: {
      question: input.question,
      identity: input.identity,
      signals,
      triage_agent: triage,
      context: input.context
    },
    schema: diagnosticResultSchema
  });

  return {
    agent: "diagnostic_agent",
    result: diagnostic
  };
}

async function runReporterAgent(
  config: LlmRunnerConfig,
  fetchImpl: typeof fetch,
  input: WorkflowInput,
  signals: ReturnType<typeof analyzeIssue>,
  triage: TriageResult,
  specialist: SpecialistResult
): Promise<WorkflowResult> {
  const result = await callJsonAgent(config, fetchImpl, {
    agent: "reporter_agent",
    system:
      "你是 OpenClaw 支持工作流的回复 Agent。你只根据前序 agent 的结构化结果整理最终 JSON，不新增事实。必须输出 JSON：decision、userMessage、staffSummary。",
    payload: {
      question: input.question,
      identity: input.identity,
      signals,
      triage_agent: triage,
      [specialist.agent]: specialist.result,
      instructions: {
        resolved: "只有 diagnostic_agent 已给出低风险且具体的建议时才允许 resolved。",
        escalate: "safety_agent、human_handoff、证据不足或高风险场景必须 escalate。"
      }
    },
    schema: workflowResultSchema
  });

  if (specialist.agent !== "diagnostic_agent" && result.decision !== "escalate") {
    return {
      decision: "escalate",
      userMessage: result.userMessage,
      staffSummary: result.staffSummary ?? "Agent 判断需要工作人员处理。"
    };
  }

  return result;
}

async function callJsonAgent<T>(
  config: LlmRunnerConfig,
  fetchImpl: typeof fetch,
  request: {
    agent: string;
    system: string;
    payload: JsonObject;
    schema: z.ZodType<T>;
  }
): Promise<T> {
  const response = await fetchImpl(`${trimTrailingSlash(config.baseUrl)}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`
    },
    body: JSON.stringify({
      model: config.model,
      temperature: config.temperature,
      response_format: { type: "json_object" },
      messages: buildMessages(config.provider, request)
    })
  });

  if (!response.ok) {
    throw new Error(`LLM request failed: HTTP ${response.status}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  const content = payload.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("LLM response did not contain message content");
  }

  return request.schema.parse(JSON.parse(content));
}

function buildMessages(
  provider: string,
  request: {
    agent: string;
    system: string;
    payload: JsonObject;
  }
) {
  return [
    {
      role: "system",
      content: request.system
    },
    {
      role: "user",
      content: JSON.stringify({
        provider,
        agent: request.agent,
        ...request.payload
      })
    }
  ];
}

type WorkflowInput = {
  question: string;
  identity: IdentityResolution;
  context: JsonObject;
};

type SpecialistResult =
  | {
      agent: "diagnostic_agent";
      result: DiagnosticResult;
    }
  | {
      agent: "safety_agent";
      result: SafetyResult;
    }
  | {
      agent: "human_handoff";
      result: SafetyResult;
    };

function trimTrailingSlash(value: string) {
  return value.endsWith("/") ? value.slice(0, -1) : value;
}

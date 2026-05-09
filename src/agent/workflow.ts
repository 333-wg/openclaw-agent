import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { analyzeIssue, type WorkflowSignals } from "./tools.js";
import type { IdentityResolution } from "../domain/identity.js";
import type { JsonObject } from "../types.js";

export type AgentDecision = "need_binding" | "resolved" | "escalate";

export interface AgentWorkflowInput {
  question: string;
  identity: IdentityResolution;
  context: JsonObject;
}

export interface AgentWorkflowResult {
  decision: AgentDecision;
  userMessage?: string;
  staffSummary?: string;
}

const WorkflowState = Annotation.Root({
  question: Annotation<string>(),
  identity: Annotation<IdentityResolution>(),
  context: Annotation<JsonObject>(),
  signals: Annotation<WorkflowSignals | undefined>(),
  decision: Annotation<AgentDecision | undefined>(),
  userMessage: Annotation<string | undefined>(),
  staffSummary: Annotation<string | undefined>()
});

type WorkflowStateValue = typeof WorkflowState.State;
type WorkflowStateUpdate = Partial<WorkflowStateValue>;

export async function runAgentWorkflow(input: AgentWorkflowInput): Promise<AgentWorkflowResult> {
  const graph = createAgentGraph();
  const state = await graph.invoke(input);

  return {
    decision: state.decision ?? "escalate",
    userMessage: state.userMessage,
    staffSummary: state.staffSummary
  };
}

function createAgentGraph() {
  return new StateGraph(WorkflowState)
    .addNode("triageAgent", triageAgent)
    .addNode("diagnosticAgent", diagnosticAgent)
    .addNode("reporterAgent", reporterAgent)
    .addEdge(START, "triageAgent")
    .addEdge("triageAgent", "diagnosticAgent")
    .addEdge("diagnosticAgent", "reporterAgent")
    .addEdge("reporterAgent", END)
    .compile();
}

async function triageAgent(state: WorkflowStateValue): Promise<WorkflowStateUpdate> {
  if (state.identity.status === "requires_binding") {
    return { signals: { issueType: "binding" } };
  }

  return { signals: analyzeIssue(state.question, state.context) };
}

async function diagnosticAgent(state: WorkflowStateValue): Promise<WorkflowStateUpdate> {
  switch (state.signals?.issueType) {
    case "binding":
      return {
        decision: "need_binding",
        userMessage: "为了继续处理，请先绑定你的 OpenClaw 账号。"
      };
    case "known_install":
      return {
        decision: "resolved",
        userMessage:
          "OpenClaw 插件安装请先确认 Node.js 版本、OpenClaw 版本和插件目录权限。若安装命令失败，请把完整报错发给我继续排查。"
      };
    case "recent_known_error":
      return {
        decision: "resolved",
        userMessage: `我查到最近的相关错误：${state.signals.matchedErrorMessage}。请先按这个错误线索检查插件日志、依赖版本和启动权限；如果仍失败，把新的完整报错继续发我。`
      };
    case "high_risk":
      return {
        decision: "escalate",
        staffSummary: "用户请求涉及高风险操作，需要工作人员确认后处理。"
      };
    default:
      return {
        decision: "escalate",
        staffSummary: "Agent 未找到可信解决方案，需要工作人员处理。"
      };
  }
}

async function reporterAgent(state: WorkflowStateValue): Promise<WorkflowStateUpdate> {
  if (state.decision === "escalate" && !state.userMessage) {
    return {
      userMessage: "问题已记录并转交工作人员处理，处理完成后会在当前对话同步结果。"
    };
  }

  return {};
}

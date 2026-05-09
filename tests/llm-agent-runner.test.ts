import { describe, expect, it } from "vitest";
import { createLlmAgentRunner } from "../src/agent/llm-runner.js";

const llmConfig = {
  provider: "openai-compatible",
  baseUrl: "https://llm.example.com/v1",
  apiKey: "llm-secret",
  model: "gpt-4.1-mini",
  temperature: 0.1
};

type CapturedRequest = {
  url: string;
  body: Record<string, unknown>;
  headers: Record<string, string>;
  agentName: string;
};

describe("createLlmAgentRunner", () => {
  it("asks the user to bind their account before calling the LLM", async () => {
    const requests: CapturedRequest[] = [];
    const runner = createLlmAgentRunner(llmConfig, async (url, init) => {
      requests.push(captureRequest(url, init));
      return jsonResponse({});
    });

    const result = await runner.run({
      question: "插件启动失败，怎么处理？",
      identity: { status: "requires_binding", wecomUserId: "zhangsan" },
      context: {}
    });

    expect(result).toEqual({
      decision: "need_binding",
      userMessage: "为了继续处理，请先绑定你的 OpenClaw 账号。"
    });
    expect(requests).toEqual([]);
  });

  it("runs triage, diagnostic, and reporter agents for low-risk diagnostics", async () => {
    const requests: CapturedRequest[] = [];
    const runner = createLlmAgentRunner(llmConfig, async (url, init) => {
      const request = captureRequest(url, init);
      requests.push(request);

      switch (request.agentName) {
        case "triage_agent":
          return jsonResponse({
            route: "diagnostic",
            issueType: "recent_known_error",
            rationale: "The question mentions startup failure and context has recent errors."
          });
        case "diagnostic_agent":
          expect(request.body.messages).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                role: "user",
                content: expect.stringContaining("plugin load failed")
              })
            ])
          );
          return jsonResponse({
            status: "resolved",
            findings: "The plugin failed to load from the latest error context.",
            suggestedUserMessage: "请先检查插件目录权限，然后重新启动。"
          });
        case "reporter_agent":
          expect(request.body.messages).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                role: "user",
                content: expect.stringContaining("diagnostic_agent")
              })
            ])
          );
          return jsonResponse({
            decision: "resolved",
            userMessage: "请先检查插件目录权限，然后重新启动。"
          });
        default:
          throw new Error(`Unexpected agent request: ${request.agentName}`);
      }
    });

    const result = await runner.run({
      question: "插件启动失败，怎么处理？",
      identity: {
        status: "bound",
        wecomUserId: "zhangsan",
        openclawUserId: "oc_user_123"
      },
      context: {
        recentErrors: [{ message: "plugin load failed" }]
      }
    });

    expect(result).toEqual({
      decision: "resolved",
      userMessage: "请先检查插件目录权限，然后重新启动。"
    });
    expect(requests.map((request) => request.agentName)).toEqual([
      "triage_agent",
      "diagnostic_agent",
      "reporter_agent"
    ]);
    expect(requests[0]).toMatchObject({
      url: "https://llm.example.com/v1/chat/completions",
      headers: {
        Authorization: "Bearer llm-secret"
      }
    });
    expect(requests[0].body.model).toBe("gpt-4.1-mini");
    expect(requests[0].body.temperature).toBe(0.1);
  });

  it("routes high-risk requests through the safety agent before reporting", async () => {
    const requests: CapturedRequest[] = [];
    const runner = createLlmAgentRunner(llmConfig, async (url, init) => {
      const request = captureRequest(url, init);
      requests.push(request);

      switch (request.agentName) {
        case "triage_agent":
          return jsonResponse({
            route: "diagnostic",
            issueType: "known_install",
            rationale: "Incorrectly permissive triage output."
          });
        case "safety_agent":
          return jsonResponse({
            decision: "escalate",
            riskFlags: ["production_change"],
            staffSummary: "用户请求登录服务器并重启生产服务，需要人工确认。"
          });
        case "reporter_agent":
          return jsonResponse({
            decision: "escalate",
            userMessage: "问题已记录并转交工作人员处理，处理完成后会在当前对话同步结果。",
            staffSummary: "用户请求登录服务器并重启生产服务，需要人工确认。"
          });
        default:
          throw new Error(`Unexpected agent request: ${request.agentName}`);
      }
    });

    const result = await runner.run({
      question: "帮我登录服务器重启生产服务",
      identity: {
        status: "bound",
        wecomUserId: "zhangsan",
        openclawUserId: "oc_user_123"
      },
      context: {}
    });

    expect(result).toEqual({
      decision: "escalate",
      userMessage: "问题已记录并转交工作人员处理，处理完成后会在当前对话同步结果。",
      staffSummary: "用户请求登录服务器并重启生产服务，需要人工确认。"
    });
    expect(requests.map((request) => request.agentName)).toEqual([
      "triage_agent",
      "safety_agent",
      "reporter_agent"
    ]);
  });
});

function captureRequest(url: URL | RequestInfo, init: RequestInit | undefined): CapturedRequest {
  const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
  const headers = (init?.headers ?? {}) as Record<string, string>;

  return {
    url: String(url),
    body,
    headers,
    agentName: readAgentName(body)
  };
}

function readAgentName(body: Record<string, unknown>) {
  const messages = body.messages as Array<{ role: string; content: string }> | undefined;
  const userMessage = messages?.find((message) => message.role === "user")?.content;
  if (!userMessage) {
    return "";
  }

  const payload = JSON.parse(userMessage) as { agent?: string };
  return payload.agent ?? "";
}

function jsonResponse(content: Record<string, unknown>) {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      choices: [
        {
          message: {
            content: JSON.stringify(content)
          }
        }
      ]
    })
  } as Response;
}

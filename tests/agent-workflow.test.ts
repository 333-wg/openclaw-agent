import { describe, expect, it } from "vitest";
import { runAgentWorkflow } from "../src/agent/workflow.js";

describe("runAgentWorkflow", () => {
  it("asks the user to bind their account when identity is missing", async () => {
    const result = await runAgentWorkflow({
      question: "插件启动失败",
      identity: { status: "requires_binding", wecomUserId: "zhangsan" },
      context: {}
    });

    expect(result).toEqual({
      decision: "need_binding",
      userMessage: "为了继续处理，请先绑定你的 OpenClaw 账号。"
    });
  });

  it("answers known low-risk questions", async () => {
    const result = await runAgentWorkflow({
      question: "OpenClaw 插件怎么安装？",
      identity: {
        status: "bound",
        wecomUserId: "zhangsan",
        openclawUserId: "oc_user_123"
      },
      context: {}
    });

    expect(result.decision).toBe("resolved");
    expect(result.userMessage).toContain("安装");
  });

  it("uses recent error context to give a low-risk diagnostic reply", async () => {
    const result = await runAgentWorkflow({
      question: "OpenClaw 插件启动失败，怎么处理？",
      identity: {
        status: "bound",
        wecomUserId: "zhangsan",
        openclawUserId: "oc_user_123"
      },
      context: {
        recentErrors: [{ message: "plugin load failed" }]
      }
    });

    expect(result.decision).toBe("resolved");
    expect(result.userMessage).toContain("plugin load failed");
  });

  it("escalates high-risk requests", async () => {
    const result = await runAgentWorkflow({
      question: "帮我登录服务器重启生产服务",
      identity: {
        status: "bound",
        wecomUserId: "zhangsan",
        openclawUserId: "oc_user_123"
      },
      context: {}
    });

    expect(result.decision).toBe("escalate");
    expect(result.staffSummary).toContain("高风险");
  });

  it("escalates unknown issues", async () => {
    const result = await runAgentWorkflow({
      question: "出现了一个没见过的内部错误 ABC-999",
      identity: {
        status: "bound",
        wecomUserId: "zhangsan",
        openclawUserId: "oc_user_123"
      },
      context: {}
    });

    expect(result.decision).toBe("escalate");
    expect(result.staffSummary).toContain("需要工作人员处理");
  });
});

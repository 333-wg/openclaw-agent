import { describe, expect, it } from "vitest";
import { buildServer } from "../src/server.js";

describe("POST /api/wecom/unhandled-issue", () => {
  it("processes an issue and returns the processor acknowledgement", async () => {
    const app = buildServer({
      issueProcessor: {
        processUnhandledIssue: async () => ({
          ok: true,
          caseNo: "OC-20260508-0001",
          message: "问题已记录并转交工作人员处理，处理完成后会在当前对话同步结果。",
          decision: "escalate"
        })
      }
    });

    const response = await app.inject({
      method: "POST",
      url: "/api/wecom/unhandled-issue",
      payload: {
        wecom_userid: "zhangsan",
        wecom_chatid: "zhangsan",
        question: "OpenClaw 插件启动失败",
        reason: "机器人无法确定答案"
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      ok: true,
      case_no: "OC-20260508-0001",
      message: "问题已记录并转交工作人员处理，处理完成后会在当前对话同步结果。",
      decision: "escalate"
    });
  });

  it("rejects requests without a user id", async () => {
    const app = buildServer();

    const response = await app.inject({
      method: "POST",
      url: "/api/wecom/unhandled-issue",
      payload: {
        question: "OpenClaw 插件启动失败"
      }
    });

    expect(response.statusCode).toBe(400);
  });
});

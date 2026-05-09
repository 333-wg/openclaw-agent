import { describe, expect, it, vi } from "vitest";
import {
  buildStaffTextCardMessage,
  createWecomStaffNotifier,
  WecomAppMessageClient,
  type StaffTextCardPayload
} from "../src/integrations/wecom-app-message.js";

describe("buildStaffTextCardMessage", () => {
  it("builds an Enterprise WeChat app textcard payload", () => {
    const payload = buildStaffTextCardMessage({
      agentId: 1000002,
      recipients: ["staff_a", "staff_b"],
      title: "OpenClaw 新问题待处理",
      description: "用户请求涉及高风险操作，需要工作人员确认后处理。",
      url: "https://admin.example.com/cases/OC-1"
    });

    expect(payload).toEqual({
      touser: "staff_a|staff_b",
      msgtype: "textcard",
      agentid: 1000002,
      textcard: {
        title: "OpenClaw 新问题待处理",
        description: "用户请求涉及高风险操作，需要工作人员确认后处理。",
        url: "https://admin.example.com/cases/OC-1",
        btntxt: "查看工单"
      }
    });
  });
});

describe("WecomAppMessageClient", () => {
  it("gets an app access token and sends the textcard payload", async () => {
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith("https://qyapi.weixin.qq.com/cgi-bin/gettoken")) {
        return jsonResponse({ errcode: 0, errmsg: "ok", access_token: "token-1" });
      }

      if (url.startsWith("https://qyapi.weixin.qq.com/cgi-bin/message/send")) {
        return jsonResponse({ errcode: 0, errmsg: "ok" });
      }

      throw new Error(`Unexpected URL: ${url}`);
    });
    const client = new WecomAppMessageClient({
      corpId: "corp-id",
      appSecret: "app-secret",
      fetcher
    });
    const payload = buildStaffTextCardMessage({
      agentId: 1000002,
      recipients: ["staff_a"],
      title: "OpenClaw 新问题待处理",
      description: "需要人工处理。",
      url: "https://admin.example.com/cases/OC-1"
    });

    await client.sendApplicationMessage(payload);

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[0][0]).toBe(
      "https://qyapi.weixin.qq.com/cgi-bin/gettoken?corpid=corp-id&corpsecret=app-secret"
    );
    expect(fetcher.mock.calls[1][0]).toBe(
      "https://qyapi.weixin.qq.com/cgi-bin/message/send?access_token=token-1"
    );
    expect(fetcher.mock.calls[1][1]).toMatchObject({
      method: "POST",
      headers: { "content-type": "application/json" }
    });
    expect(JSON.parse(fetcher.mock.calls[1][1]?.body as string)).toEqual(payload);
  });

  it("surfaces Enterprise WeChat API errors", async () => {
    const fetcher = vi.fn(async (url: string) => {
      if (url.startsWith("https://qyapi.weixin.qq.com/cgi-bin/gettoken")) {
        return jsonResponse({ errcode: 0, errmsg: "ok", access_token: "token-1" });
      }

      return jsonResponse({ errcode: 40003, errmsg: "invalid userid" });
    });
    const client = new WecomAppMessageClient({
      corpId: "corp-id",
      appSecret: "app-secret",
      fetcher
    });

    await expect(
      client.sendApplicationMessage(
        buildStaffTextCardMessage({
          agentId: 1000002,
          recipients: ["missing_user"],
          title: "OpenClaw 新问题待处理",
          description: "需要人工处理。",
          url: "https://admin.example.com/cases/OC-1"
        })
      )
    ).rejects.toThrow("Failed to send WeCom app message: invalid userid");
  });
});

describe("createWecomStaffNotifier", () => {
  it("formats escalation details and sends a staff textcard", async () => {
    const sent: StaffTextCardPayload[] = [];
    const notifier = createWecomStaffNotifier(
      {
        agentId: 1000002,
        recipients: ["staff_a", "staff_b"],
        adminBaseUrl: "https://admin.example.com/"
      },
      {
        sendApplicationMessage: async (payload) => {
          sent.push(payload);
        }
      }
    );

    await notifier.notify({
      caseNo: "OC-20260508-0007",
      wecomUserId: "zhangsan",
      question: "帮我登录服务器重启生产服务",
      summary: "用户请求涉及高风险操作，需要工作人员确认后处理。"
    });

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      touser: "staff_a|staff_b",
      msgtype: "textcard",
      agentid: 1000002,
      textcard: {
        title: "OpenClaw 新问题待处理",
        url: "https://admin.example.com/cases/OC-20260508-0007",
        btntxt: "查看工单"
      }
    });
    expect(sent[0].textcard.description).toContain("工单号：OC-20260508-0007");
    expect(sent[0].textcard.description).toContain("用户：zhangsan");
    expect(sent[0].textcard.description).toContain("问题：帮我登录服务器重启生产服务");
    expect(sent[0].textcard.description).toContain(
      "分析：用户请求涉及高风险操作，需要工作人员确认后处理。"
    );
  });
});

function jsonResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body
  } as Response;
}

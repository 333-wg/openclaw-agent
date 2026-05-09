import { describe, expect, it, vi } from "vitest";
import {
  createCaseReplyMessage,
  createWecomAiBotClient,
  sendCaseReply,
  type WecomAiBotClient
} from "../src/integrations/wecom-aibot.js";

describe("sendCaseReply", () => {
  it("sends replies to a one-on-one robot conversation by user id", async () => {
    const client: WecomAiBotClient = { sendMessage: vi.fn(async () => undefined) };

    await sendCaseReply(client, { wecomUserId: "zhangsan" }, "问题已处理完成");

    expect(client.sendMessage).toHaveBeenCalledWith("zhangsan", {
      msgtype: "text",
      text: { content: "问题已处理完成" }
    });
  });

  it("sends group replies by chat id when present", async () => {
    const client: WecomAiBotClient = { sendMessage: vi.fn(async () => undefined) };

    await sendCaseReply(
      client,
      { wecomUserId: "zhangsan", wecomChatId: "group_chat_1" },
      "问题已处理完成"
    );

    expect(client.sendMessage).toHaveBeenCalledWith("group_chat_1", {
      msgtype: "text",
      text: { content: "问题已处理完成" }
    });
  });
});

describe("createCaseReplyMessage", () => {
  it("includes the case number and final resolution", () => {
    expect(
      createCaseReplyMessage({
        caseNo: "OC-20260508-0007",
        resolution: "插件目录权限已修复，请重新启动 OpenClaw。"
      })
    ).toBe("工单 OC-20260508-0007 已处理完成：插件目录权限已修复，请重新启动 OpenClaw。");
  });
});

describe("createWecomAiBotClient", () => {
  it("creates and connects an Enterprise WeChat AI Bot SDK client", async () => {
    const sdkClient = {
      connect: vi.fn(),
      sendMessage: vi.fn(async () => ({ errcode: 0 }))
    };
    const createSdkClient = vi.fn(() => sdkClient);

    const client = createWecomAiBotClient(
      {
        botId: "bot-id",
        secret: "bot-secret"
      },
      createSdkClient
    );
    await client.sendMessage("zhangsan", {
      msgtype: "text",
      text: { content: "问题已处理完成" }
    });

    expect(createSdkClient).toHaveBeenCalledWith({
      botId: "bot-id",
      secret: "bot-secret"
    });
    expect(sdkClient.connect).toHaveBeenCalledTimes(1);
    expect(sdkClient.sendMessage).toHaveBeenCalledWith("zhangsan", {
      msgtype: "text",
      text: { content: "问题已处理完成" }
    });
  });
});

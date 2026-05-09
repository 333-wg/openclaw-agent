import { describe, expect, it, vi } from "vitest";
import {
  CaseNotFoundError,
  CaseResolutionService,
  type CaseResolutionRepository
} from "../src/domain/case-resolution.js";
import type { WecomAiBotClient } from "../src/integrations/wecom-aibot.js";

describe("CaseResolutionService", () => {
  it("marks the case resolved, records an event, and replies to the original WeCom conversation", async () => {
    const events: unknown[] = [];
    const repository: CaseResolutionRepository = {
      resolveCase: async (input) => ({
        id: "case_uuid_1",
        caseNo: input.caseNo,
        wecomUserId: "zhangsan",
        wecomChatId: "group_chat_1",
        resolution: input.resolution
      }),
      recordCaseResolvedEvent: async (event) => {
        events.push(event);
      }
    };
    const aiBotClient: WecomAiBotClient = {
      sendMessage: vi.fn(async () => undefined)
    };
    const service = new CaseResolutionService(repository, aiBotClient);

    const result = await service.resolveCase({
      caseNo: "OC-20260508-0007",
      resolution: "插件目录权限已修复，请重新启动 OpenClaw。",
      operatorUserId: "staff_a"
    });

    expect(result).toEqual({
      ok: true,
      caseNo: "OC-20260508-0007",
      message: "工单 OC-20260508-0007 已处理完成：插件目录权限已修复，请重新启动 OpenClaw。"
    });
    expect(events).toEqual([
      {
        caseId: "case_uuid_1",
        resolution: "插件目录权限已修复，请重新启动 OpenClaw。",
        operatorUserId: "staff_a"
      }
    ]);
    expect(aiBotClient.sendMessage).toHaveBeenCalledWith("group_chat_1", {
      msgtype: "text",
      text: {
        content: "工单 OC-20260508-0007 已处理完成：插件目录权限已修复，请重新启动 OpenClaw。"
      }
    });
  });

  it("surfaces missing cases as a case-not-found error", async () => {
    const repository: CaseResolutionRepository = {
      resolveCase: async () => {
        throw new CaseNotFoundError("OC-missing");
      },
      recordCaseResolvedEvent: async () => undefined
    };
    const service = new CaseResolutionService(repository, {
      sendMessage: async () => undefined
    });

    await expect(
      service.resolveCase({
        caseNo: "OC-missing",
        resolution: "已处理。"
      })
    ).rejects.toBeInstanceOf(CaseNotFoundError);
  });
});

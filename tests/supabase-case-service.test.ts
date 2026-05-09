import { describe, expect, it } from "vitest";
import { SupabaseCaseService, type CaseDatabase } from "../src/domain/cases.js";

describe("SupabaseCaseService", () => {
  it("stores the WeCom contact, support case, and received event", async () => {
    const operations: Array<{ name: string; payload: unknown }> = [];
    const database: CaseDatabase = {
      upsertWecomContact: async (contact) => {
        operations.push({ name: "upsertWecomContact", payload: contact });
      },
      insertSupportCase: async (supportCase) => {
        operations.push({ name: "insertSupportCase", payload: supportCase });
        return { id: "case_uuid_1", caseNo: supportCase.caseNo };
      },
      insertCaseEvent: async (event) => {
        operations.push({ name: "insertCaseEvent", payload: event });
      },
      updateSupportCase: async (update) => {
        operations.push({ name: "updateSupportCase", payload: update });
      }
    };
    const service = new SupabaseCaseService(database, {
      now: () => new Date("2026-05-08T09:30:00.000Z"),
      nextSequence: () => 7
    });

    const result = await service.createFromWecomIssue({
      wecom_userid: "zhangsan",
      wecom_chatid: "chat_1",
      question: "OpenClaw 插件启动失败",
      reason: "机器人无法确定答案",
      context: { source: "wecom_ai_bot" }
    });

    expect(result).toEqual({
      caseId: "case_uuid_1",
      caseNo: "OC-20260508-0007",
      status: "received"
    });
    expect(operations).toEqual([
      {
        name: "upsertWecomContact",
        payload: {
          wecomUserId: "zhangsan",
          wecomChatId: "chat_1"
        }
      },
      {
        name: "insertSupportCase",
        payload: {
          caseNo: "OC-20260508-0007",
          wecomUserId: "zhangsan",
          wecomChatId: "chat_1",
          title: "OpenClaw 插件启动失败",
          originalMessage: "OpenClaw 插件启动失败",
          status: "received",
          priority: "normal",
          category: "unknown"
        }
      },
      {
        name: "insertCaseEvent",
        payload: {
          caseId: "case_uuid_1",
          eventType: "wecom_issue_received",
          payload: {
            reason: "机器人无法确定答案",
            context: { source: "wecom_ai_bot" }
          }
        }
      }
    ]);
  });

  it("updates the case status and records a status event", async () => {
    const operations: Array<{ name: string; payload: unknown }> = [];
    const database: CaseDatabase = {
      upsertWecomContact: async () => undefined,
      insertSupportCase: async () => ({ id: "case_uuid_1", caseNo: "OC-20260508-0007" }),
      insertCaseEvent: async (event) => {
        operations.push({ name: "insertCaseEvent", payload: event });
      },
      updateSupportCase: async (update) => {
        operations.push({ name: "updateSupportCase", payload: update });
      }
    };
    const service = new SupabaseCaseService(database);

    await service.updateCaseStatus({
      caseId: "case_uuid_1",
      status: "pending_staff",
      category: "agent_escalated"
    });

    expect(operations).toEqual([
      {
        name: "updateSupportCase",
        payload: {
          caseId: "case_uuid_1",
          status: "pending_staff",
          category: "agent_escalated"
        }
      },
      {
        name: "insertCaseEvent",
        payload: {
          caseId: "case_uuid_1",
          eventType: "case_status_updated",
          payload: {
            status: "pending_staff",
            category: "agent_escalated"
          }
        }
      }
    ]);
  });
});

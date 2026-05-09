import { describe, expect, it } from "vitest";
import { SupabaseCaseDatabase, type SupabaseClientLike } from "../src/integrations/supabase-case-database.js";

describe("SupabaseCaseDatabase", () => {
  it("maps case records to Supabase tables", async () => {
    const calls: Array<{ table: string; method: string; payload: unknown; options?: unknown }> = [];
    const client: SupabaseClientLike = {
      from: (table) => ({
        upsert: async (payload, options) => {
          calls.push({ table, method: "upsert", payload, options });
          return { data: null, error: null };
        },
        insert: <T = unknown>(payload: unknown) => {
          calls.push({ table, method: "insert", payload });
          return {
            select: () => ({
              single: async () => ({
                data: { id: "case_uuid_1", case_no: "OC-20260508-0007" } as T,
                error: null
              })
            })
          };
        },
        update: <T = unknown>(payload: unknown) => {
          calls.push({ table, method: "update", payload });
          return {
            eq: () => ({
              select: () => ({
                single: async () => ({ data: { id: "case_uuid_1" } as T, error: null })
              })
            })
          };
        }
      })
    };
    const database = new SupabaseCaseDatabase(client);

    await database.upsertWecomContact({
      wecomUserId: "zhangsan",
      wecomChatId: "chat_1"
    });
    const inserted = await database.insertSupportCase({
      caseNo: "OC-20260508-0007",
      wecomUserId: "zhangsan",
      wecomChatId: "chat_1",
      title: "OpenClaw 插件启动失败",
      originalMessage: "OpenClaw 插件启动失败",
      status: "received",
      priority: "normal",
      category: "unknown"
    });
    await database.insertCaseEvent({
      caseId: "case_uuid_1",
      eventType: "wecom_issue_received",
      payload: { reason: "机器人无法确定答案" }
    });
    await database.updateSupportCase({
      caseId: "case_uuid_1",
      status: "pending_staff",
      category: "agent_escalated"
    });

    expect(inserted).toEqual({ id: "case_uuid_1", caseNo: "OC-20260508-0007" });
    expect(calls).toEqual([
      {
        table: "wecom_contacts",
        method: "upsert",
        payload: {
          wecom_userid: "zhangsan",
          wecom_chatid: "chat_1"
        },
        options: { onConflict: "wecom_userid" }
      },
      {
        table: "support_cases",
        method: "insert",
        payload: {
          case_no: "OC-20260508-0007",
          wecom_userid: "zhangsan",
          wecom_chatid: "chat_1",
          openclaw_user_id: undefined,
          title: "OpenClaw 插件启动失败",
          original_message: "OpenClaw 插件启动失败",
          status: "received",
          priority: "normal",
          category: "unknown"
        }
      },
      {
        table: "case_events",
        method: "insert",
        payload: {
          case_id: "case_uuid_1",
          event_type: "wecom_issue_received",
          payload: { reason: "机器人无法确定答案" }
        }
      },
      {
        table: "support_cases",
        method: "update",
        payload: {
          status: "pending_staff",
          category: "agent_escalated"
        }
      }
    ]);
  });
});

import { describe, expect, it } from "vitest";
import {
  CaseNotFoundError,
  type ResolvedCaseRecord
} from "../src/domain/case-resolution.js";
import {
  SupabaseCaseResolutionRepository,
  type SupabaseCaseResolutionClientLike
} from "../src/integrations/supabase-case-resolution-repository.js";

describe("SupabaseCaseResolutionRepository", () => {
  it("updates a support case and records the resolved event", async () => {
    const calls: Array<{ table: string; method: string; payload?: unknown; filters?: unknown[] }> = [];
    const client = fakeClient(calls, {
      id: "case_uuid_1",
      case_no: "OC-20260508-0007",
      wecom_userid: "zhangsan",
      wecom_chatid: "group_chat_1",
      resolution: "插件目录权限已修复，请重新启动 OpenClaw。"
    });
    const repository = new SupabaseCaseResolutionRepository(client);

    const resolved = await repository.resolveCase({
      caseNo: "OC-20260508-0007",
      resolution: "插件目录权限已修复，请重新启动 OpenClaw。"
    });
    await repository.recordCaseResolvedEvent({
      caseId: "case_uuid_1",
      resolution: "插件目录权限已修复，请重新启动 OpenClaw。",
      operatorUserId: "staff_a"
    });

    expect(resolved).toEqual({
      id: "case_uuid_1",
      caseNo: "OC-20260508-0007",
      wecomUserId: "zhangsan",
      wecomChatId: "group_chat_1",
      resolution: "插件目录权限已修复，请重新启动 OpenClaw。"
    } satisfies ResolvedCaseRecord);
    expect(calls).toEqual([
      {
        table: "support_cases",
        method: "update",
        payload: {
          status: "resolved",
          resolution: "插件目录权限已修复，请重新启动 OpenClaw。"
        },
        filters: [{ field: "case_no", value: "OC-20260508-0007" }]
      },
      {
        table: "case_events",
        method: "insert",
        payload: {
          case_id: "case_uuid_1",
          event_type: "case_resolved",
          payload: {
            resolution: "插件目录权限已修复，请重新启动 OpenClaw。",
            operator_userid: "staff_a"
          }
        }
      }
    ]);
  });

  it("throws a case-not-found error when Supabase returns no updated row", async () => {
    const repository = new SupabaseCaseResolutionRepository(fakeClient([], null));

    await expect(
      repository.resolveCase({
        caseNo: "OC-missing",
        resolution: "已处理。"
      })
    ).rejects.toBeInstanceOf(CaseNotFoundError);
  });
});

function fakeClient(
  calls: Array<{ table: string; method: string; payload?: unknown; filters?: unknown[] }>,
  updateRow: unknown
): SupabaseCaseResolutionClientLike {
  return {
    from: (table) => ({
      update: (payload: unknown) => {
        const filters: unknown[] = [];
        calls.push({ table, method: "update", payload, filters });
        return {
          eq: (field: string, value: string) => {
            filters.push({ field, value });
            return {
              select: () => ({
                maybeSingle: async () => ({ data: updateRow, error: null })
              })
            };
          }
        } as any;
      },
      insert: (payload: unknown) => {
        calls.push({ table, method: "insert", payload });
        return {
          select: () => ({
            single: async () => ({ data: { id: "event_uuid_1" }, error: null })
          })
        } as any;
      }
    })
  };
}

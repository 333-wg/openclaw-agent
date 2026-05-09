import { describe, expect, it } from "vitest";
import {
  SupabaseCaseTraceRepository,
  type SupabaseCaseTraceClientLike
} from "../src/integrations/supabase-case-trace-repository.js";

describe("SupabaseCaseTraceRepository", () => {
  it("maps context snapshots and Agent runs to Supabase tables", async () => {
    const calls: Array<{ table: string; payload: unknown }> = [];
    const client: SupabaseCaseTraceClientLike = {
      from: (table) => ({
        insert: (payload: unknown) => {
          calls.push({ table, payload });
          return {
            select: () => ({
              single: async () => ({ data: { id: "inserted_id" }, error: null })
            })
          } as any;
        }
      })
    };
    const repository = new SupabaseCaseTraceRepository(client);

    await repository.recordContextSnapshot({
      caseId: "case_uuid_1",
      context: {
        user: { openclawUserId: "oc_user_123" },
        servers: []
      }
    });
    await repository.recordAgentRun({
      caseId: "case_uuid_1",
      agentName: "mvp_agent_workflow",
      status: "completed",
      input: {
        question: "帮我登录服务器重启生产服务"
      },
      output: {
        decision: "escalate"
      }
    });

    expect(calls).toEqual([
      {
        table: "case_context_snapshots",
        payload: {
          case_id: "case_uuid_1",
          context: {
            user: { openclawUserId: "oc_user_123" },
            servers: []
          }
        }
      },
      {
        table: "agent_runs",
        payload: {
          case_id: "case_uuid_1",
          agent_name: "mvp_agent_workflow",
          status: "completed",
          input: {
            question: "帮我登录服务器重启生产服务"
          },
          output: {
            decision: "escalate"
          }
        }
      }
    ]);
  });
});

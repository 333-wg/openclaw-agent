import { describe, expect, it } from "vitest";
import { SupabaseContextProvider } from "../src/integrations/supabase-context-provider.js";

describe("SupabaseContextProvider", () => {
  it("loads sanitized user context from Supabase-like queries", async () => {
    const provider = new SupabaseContextProvider(fakeContextClient({
      user: {
        openclaw_user_id: "oc_user_123",
        email: "user@example.com",
        phone: "13800000000",
        company: "OpenClaw",
        plan: "pro",
        account_status: "active",
        profile: {
          password: "never-show-this",
          servers: [
            {
              name: "prod-01",
              host: "10.0.0.8",
              sshKey: "PRIVATE KEY",
              status: "online"
            }
          ]
        }
      },
      recentCases: [
        {
          case_no: "OC-20260508-0001",
          title: "插件启动失败",
          status: "resolved",
          priority: "normal",
          category: "install",
          resolution: "修复目录权限"
        }
      ],
      recentEvents: [
        {
          event_type: "plugin_error",
          payload: {
            message: "plugin load failed",
            token: "secret-token"
          }
        }
      ]
    }));

    await expect(provider.buildForUser("oc_user_123")).resolves.toEqual({
      user: {
        openclawUserId: "oc_user_123",
        email: "user@example.com",
        phone: "13800000000",
        company: "OpenClaw",
        plan: "pro",
        accountStatus: "active"
      },
      servers: [
        {
          name: "prod-01",
          host: "10.0.0.8",
          status: "online"
        }
      ],
      recentCases: [
        {
          caseNo: "OC-20260508-0001",
          title: "插件启动失败",
          status: "resolved",
          priority: "normal",
          category: "install",
          resolution: "修复目录权限"
        }
      ],
      recentErrors: [
        {
          eventType: "plugin_error",
          message: "plugin load failed"
        }
      ]
    });
  });
});

function fakeContextClient(data: {
  user: Record<string, unknown> | null;
  recentCases: Record<string, unknown>[];
  recentEvents: Record<string, unknown>[];
}) {
  return {
    from: (table: string) => ({
      select: () => {
        if (table === "openclaw_users") {
          return chainSingle(data.user);
        }
        if (table === "support_cases") {
          return chainList(data.recentCases);
        }
        if (table === "case_events") {
          return chainList(data.recentEvents);
        }
        throw new Error(`Unexpected table: ${table}`);
      }
    })
  };
}

function chainSingle(data: Record<string, unknown> | null) {
  const query = {
    eq: () => query,
    maybeSingle: async () => ({ data, error: null })
  };
  return query;
}

function chainList(data: Record<string, unknown>[]) {
  const query = {
    eq: () => query,
    order: () => query,
    limit: () => query,
    then: (resolve: (value: { data: Record<string, unknown>[]; error: null }) => unknown) =>
      Promise.resolve(resolve({ data, error: null }))
  };
  return query;
}
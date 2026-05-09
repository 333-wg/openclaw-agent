import { describe, expect, it } from "vitest";
import { parseEnv } from "../src/config/env.js";

describe("parseEnv", () => {
  it("parses required deployment configuration", () => {
    expect(
      parseEnv({
        PORT: "3001",
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "service-role",
        WECOM_CORP_ID: "corp",
        WECOM_APP_AGENT_ID: "1000002",
        WECOM_APP_SECRET: "app-secret",
        WECOM_AIBOT_ID: "bot-id",
        WECOM_AIBOT_SECRET: "bot-secret",
        STAFF_DEFAULT_USERIDS: "staff_a|staff_b",
        OPENCLAW_ADMIN_BASE_URL: "https://admin.example.com",
        OPENCLAW_BIND_BASE_URL: "https://bind.example.com/wecom",
        IDENTITY_BINDING_SECRET: "binding-secret",
        INTERNAL_API_TOKEN: "internal-secret",
        LLM_PROVIDER: "openai-compatible",
        LLM_BASE_URL: "https://llm.example.com/v1",
        LLM_API_KEY: "llm-secret",
        LLM_MODEL: "gpt-4.1-mini",
        LLM_TEMPERATURE: "0.1"
      })
    ).toEqual({
      port: 3001,
      supabaseUrl: "https://example.supabase.co",
      supabaseServiceRoleKey: "service-role",
      wecomCorpId: "corp",
      wecomAppAgentId: 1000002,
      wecomAppSecret: "app-secret",
      wecomAiBotId: "bot-id",
      wecomAiBotSecret: "bot-secret",
      staffDefaultUserIds: ["staff_a", "staff_b"],
      openclawAdminBaseUrl: "https://admin.example.com",
      openclawBindBaseUrl: "https://bind.example.com/wecom",
      identityBindingSecret: "binding-secret",
      internalApiToken: "internal-secret",
      llmProvider: "openai-compatible",
      llmBaseUrl: "https://llm.example.com/v1",
      llmApiKey: "llm-secret",
      llmModel: "gpt-4.1-mini",
      llmTemperature: 0.1
    });
  });

  it("allows deployment without LLM configuration", () => {
    expect(
      parseEnv({
        PORT: "3001",
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "service-role",
        WECOM_CORP_ID: "corp",
        WECOM_APP_AGENT_ID: "1000002",
        WECOM_APP_SECRET: "app-secret",
        WECOM_AIBOT_ID: "bot-id",
        WECOM_AIBOT_SECRET: "bot-secret",
        STAFF_DEFAULT_USERIDS: "staff_a|staff_b",
        OPENCLAW_ADMIN_BASE_URL: "https://admin.example.com",
        OPENCLAW_BIND_BASE_URL: "https://bind.example.com/wecom",
        IDENTITY_BINDING_SECRET: "binding-secret",
        INTERNAL_API_TOKEN: "internal-secret"
      })
    ).toMatchObject({
      internalApiToken: "internal-secret",
      llmProvider: undefined,
      llmBaseUrl: undefined,
      llmApiKey: undefined,
      llmModel: undefined,
      llmTemperature: 0
    });
  });
});

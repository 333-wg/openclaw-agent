import { z } from "zod";

const optionalNonEmptyString = z.string().min(1).optional();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  WECOM_CORP_ID: z.string().min(1),
  WECOM_APP_AGENT_ID: z.coerce.number().int().positive(),
  WECOM_APP_SECRET: z.string().min(1),
  WECOM_AIBOT_ID: z.string().min(1),
  WECOM_AIBOT_SECRET: z.string().min(1),
  STAFF_DEFAULT_USERIDS: z.string().min(1),
  OPENCLAW_ADMIN_BASE_URL: z.string().url(),
  OPENCLAW_BIND_BASE_URL: z.string().url(),
  IDENTITY_BINDING_SECRET: z.string().min(1),
  INTERNAL_API_TOKEN: z.string().min(1),
  LLM_PROVIDER: optionalNonEmptyString,
  LLM_BASE_URL: z.string().url().optional(),
  LLM_API_KEY: optionalNonEmptyString,
  LLM_MODEL: optionalNonEmptyString,
  LLM_TEMPERATURE: z.coerce.number().min(0).max(2).default(0)
});

export interface AppEnv {
  port: number;
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  wecomCorpId: string;
  wecomAppAgentId: number;
  wecomAppSecret: string;
  wecomAiBotId: string;
  wecomAiBotSecret: string;
  staffDefaultUserIds: string[];
  openclawAdminBaseUrl: string;
  openclawBindBaseUrl: string;
  identityBindingSecret: string;
  internalApiToken: string;
  llmProvider?: string;
  llmBaseUrl?: string;
  llmApiKey?: string;
  llmModel?: string;
  llmTemperature: number;
}

export function parseEnv(env: NodeJS.ProcessEnv): AppEnv {
  const parsed = envSchema.parse(env);

  return {
    port: parsed.PORT,
    supabaseUrl: parsed.SUPABASE_URL,
    supabaseServiceRoleKey: parsed.SUPABASE_SERVICE_ROLE_KEY,
    wecomCorpId: parsed.WECOM_CORP_ID,
    wecomAppAgentId: parsed.WECOM_APP_AGENT_ID,
    wecomAppSecret: parsed.WECOM_APP_SECRET,
    wecomAiBotId: parsed.WECOM_AIBOT_ID,
    wecomAiBotSecret: parsed.WECOM_AIBOT_SECRET,
    staffDefaultUserIds: parsed.STAFF_DEFAULT_USERIDS.split("|").filter(Boolean),
    openclawAdminBaseUrl: parsed.OPENCLAW_ADMIN_BASE_URL,
    openclawBindBaseUrl: parsed.OPENCLAW_BIND_BASE_URL,
    identityBindingSecret: parsed.IDENTITY_BINDING_SECRET,
    internalApiToken: parsed.INTERNAL_API_TOKEN,
    llmProvider: parsed.LLM_PROVIDER,
    llmBaseUrl: parsed.LLM_BASE_URL,
    llmApiKey: parsed.LLM_API_KEY,
    llmModel: parsed.LLM_MODEL,
    llmTemperature: parsed.LLM_TEMPERATURE
  };
}

import { describe, expect, it } from "vitest";
import { SupabaseCaseService } from "../src/domain/cases.js";
import { IssueProcessor } from "../src/domain/issue-processor.js";
import {
  createProductionAiBotClient,
  createProductionCaseResolver,
  createProductionCaseService,
  createProductionIssueProcessor,
  createProductionStaffNotifier
} from "../src/server.js";
import { CaseResolutionService } from "../src/domain/case-resolution.js";

describe("createProductionCaseService", () => {
  it("creates a Supabase-backed case service from environment variables", () => {
    const service = createProductionCaseService(validEnv());

    expect(service).toBeInstanceOf(SupabaseCaseService);
  });

  it("creates a production issue processor", () => {
    const processor = createProductionIssueProcessor(validEnv());

    expect(processor).toBeInstanceOf(IssueProcessor);
  });

  it("creates a production staff notifier from environment variables", async () => {
    const sent: unknown[] = [];
    const notifier = createProductionStaffNotifier(validEnv(), {
      sendApplicationMessage: async (payload) => {
        sent.push(payload);
      }
    });

    await notifier.notify({
      caseNo: "OC-20260508-0007",
      wecomUserId: "zhangsan",
      question: "帮我登录服务器重启生产服务",
      summary: "用户请求涉及高风险操作，需要工作人员确认后处理。"
    });

    expect(sent).toMatchObject([
      {
        touser: "staff_a|staff_b",
        agentid: 1000002,
        textcard: {
          title: "OpenClaw 新问题待处理",
          url: "https://admin.example.com/cases/OC-20260508-0007"
        }
      }
    ]);
  });

  it("creates a production AI Bot client from environment variables", async () => {
    const sdkClient = {
      connect: () => undefined,
      sendMessage: async () => undefined
    };
    const createSdkClient = (options: unknown) => {
      expect(options).toEqual({
        botId: "bot-id",
        secret: "bot-secret"
      });
      return sdkClient;
    };

    const client = createProductionAiBotClient(validEnv(), createSdkClient);

    expect(client).toBeDefined();
  });

  it("creates a production case resolver from environment variables", () => {
    const resolver = createProductionCaseResolver(validEnv(), {
      sendMessage: async () => undefined
    });

    expect(resolver).toBeInstanceOf(CaseResolutionService);
  });
});

function validEnv() {
  return {
    PORT: "3000",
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
  };
}

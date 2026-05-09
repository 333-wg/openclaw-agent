import Fastify from "fastify";
import { createLlmAgentRunner } from "./agent/llm-runner.js";
import { parseEnv } from "./config/env.js";
import { CaseResolutionService, type CaseResolver } from "./domain/case-resolution.js";
import { InMemoryCaseService, SupabaseCaseService, type CaseService } from "./domain/cases.js";
import {
  IssueProcessor,
  type AgentRunner,
  type ContextProvider,
  type IdentityBindingService,
  type StaffNotifier,
  type UnhandledIssueProcessor
} from "./domain/issue-processor.js";
import { TokenIdentityBindingService } from "./domain/identity-binding.js";
import type { IdentityRepository } from "./domain/identity.js";
import { SupabaseCaseDatabase } from "./integrations/supabase-case-database.js";
import { SupabaseCaseResolutionRepository } from "./integrations/supabase-case-resolution-repository.js";
import { SupabaseCaseTraceRepository } from "./integrations/supabase-case-trace-repository.js";
import {
  SupabaseContextProvider,
  type SupabaseContextClientLike
} from "./integrations/supabase-context-provider.js";
import { SupabaseIdentityBindingRepository } from "./integrations/supabase-identity-binding-repository.js";
import {
  SupabaseIdentityRepository,
  type SupabaseIdentityClientLike
} from "./integrations/supabase-identity-repository.js";
import { createSupabaseClient } from "./integrations/supabase.js";
import {
  createWecomStaffNotifier,
  WecomAppMessageClient,
  type WecomApplicationMessageSender
} from "./integrations/wecom-app-message.js";
import {
  createWecomAiBotClient,
  type WecomAiBotClient,
  type WecomAiBotSdkFactory
} from "./integrations/wecom-aibot.js";
import { registerBindingRoutes } from "./routes/bindings.js";
import { registerCaseRoutes } from "./routes/cases.js";
import { registerWecomRoutes } from "./routes/wecom.js";

export interface ServerDependencies {
  caseService?: CaseService;
  issueProcessor?: UnhandledIssueProcessor;
  identityRepository?: IdentityRepository;
  contextProvider?: ContextProvider;
  staffNotifier?: StaffNotifier;
  identityBindingService?: IdentityBindingService;
  agentRunner?: AgentRunner;
  caseResolver?: CaseResolver;
  internalApiToken?: string;
}

export function buildServer(dependencies: ServerDependencies = {}) {
  const app = Fastify({ logger: true });
  const caseService = dependencies.caseService ?? new InMemoryCaseService();
  const issueProcessor =
    dependencies.issueProcessor ??
    new IssueProcessor({
      caseService,
      identityRepository: dependencies.identityRepository ?? new NoopIdentityRepository(),
      contextProvider: dependencies.contextProvider ?? new EmptyContextProvider(),
      identityBindingService: dependencies.identityBindingService,
      agentRunner: dependencies.agentRunner,
      staffNotifier: dependencies.staffNotifier ?? new NoopStaffNotifier()
    });

  app.get("/health", async () => ({ ok: true }));
  registerWecomRoutes(app, issueProcessor);
  if (dependencies.identityBindingService) {
    registerBindingRoutes(app, dependencies.identityBindingService, dependencies.internalApiToken);
  }
  if (dependencies.caseResolver) {
    registerCaseRoutes(app, dependencies.caseResolver, dependencies.internalApiToken);
  }

  return app;
}

export function createProductionCaseService(env: NodeJS.ProcessEnv = process.env): CaseService {
  const config = parseEnv(env);
  const supabase = createSupabaseClient(config);
  const database = new SupabaseCaseDatabase(supabase);

  return new SupabaseCaseService(database);
}

export function createProductionStaffNotifier(
  env: NodeJS.ProcessEnv = process.env,
  sender?: WecomApplicationMessageSender
): StaffNotifier {
  const config = parseEnv(env);
  const messageSender =
    sender ??
    new WecomAppMessageClient({
      corpId: config.wecomCorpId,
      appSecret: config.wecomAppSecret
    });

  return createWecomStaffNotifier(
    {
      agentId: config.wecomAppAgentId,
      recipients: config.staffDefaultUserIds,
      adminBaseUrl: config.openclawAdminBaseUrl
    },
    messageSender
  );
}

export function createProductionAiBotClient(
  env: NodeJS.ProcessEnv = process.env,
  createSdkClient?: WecomAiBotSdkFactory
): WecomAiBotClient {
  const config = parseEnv(env);

  return createWecomAiBotClient(
    {
      botId: config.wecomAiBotId,
      secret: config.wecomAiBotSecret
    },
    createSdkClient
  );
}

export function createProductionIdentityBindingService(
  env: NodeJS.ProcessEnv = process.env
): IdentityBindingService {
  const config = parseEnv(env);
  const supabase = createSupabaseClient(config);

  return new TokenIdentityBindingService(new SupabaseIdentityBindingRepository(supabase), {
    bindBaseUrl: config.openclawBindBaseUrl,
    signingSecret: config.identityBindingSecret
  });
}

export function createProductionAgentRunner(env: NodeJS.ProcessEnv = process.env): AgentRunner | undefined {
  const config = parseEnv(env);

  if (!config.llmBaseUrl || !config.llmApiKey || !config.llmModel) {
    return undefined;
  }

  return createLlmAgentRunner({
    provider: config.llmProvider ?? "openai-compatible",
    baseUrl: config.llmBaseUrl,
    apiKey: config.llmApiKey,
    model: config.llmModel,
    temperature: config.llmTemperature
  });
}

export function createProductionCaseResolver(
  env: NodeJS.ProcessEnv = process.env,
  aiBotClient?: WecomAiBotClient
): CaseResolver {
  const config = parseEnv(env);
  const supabase = createSupabaseClient(config);

  return new CaseResolutionService(
    new SupabaseCaseResolutionRepository(supabase),
    aiBotClient ?? createProductionAiBotClient(env)
  );
}

export function createProductionIssueProcessor(env: NodeJS.ProcessEnv = process.env) {
  const config = parseEnv(env);
  const supabase = createSupabaseClient(config);
  const caseDatabase = new SupabaseCaseDatabase(supabase);
  const identityClient = supabase as unknown as SupabaseIdentityClientLike;
  const contextClient = supabase as unknown as SupabaseContextClientLike;

  return new IssueProcessor({
    caseService: new SupabaseCaseService(caseDatabase),
    identityRepository: new SupabaseIdentityRepository(identityClient),
    contextProvider: new SupabaseContextProvider(contextClient),
    identityBindingService: createProductionIdentityBindingService(env),
    caseTraceRecorder: new SupabaseCaseTraceRepository(supabase),
    agentRunner: createProductionAgentRunner(env),
    staffNotifier: createProductionStaffNotifier(env)
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const config = parseEnv(process.env);
  const app = buildServer({
    issueProcessor: createProductionIssueProcessor(process.env),
    identityBindingService: createProductionIdentityBindingService(process.env),
    agentRunner: createProductionAgentRunner(process.env),
    caseResolver: createProductionCaseResolver(process.env),
    internalApiToken: config.internalApiToken
  });

  await app.listen({ host: "0.0.0.0", port: config.port });
}

class NoopIdentityRepository implements IdentityRepository {
  async findActiveBindingByWecomUserId() {
    return null;
  }
}

class EmptyContextProvider implements ContextProvider {
  async buildForUser() {
    return {
      user: {},
      servers: [],
      recentCases: [],
      recentErrors: []
    };
  }
}

class NoopStaffNotifier implements StaffNotifier {
  async notify() {
    return undefined;
  }
}

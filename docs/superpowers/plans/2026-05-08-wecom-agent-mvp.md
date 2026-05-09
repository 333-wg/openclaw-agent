# WeCom Agent MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first working backend chain for the Enterprise WeChat intelligent robot: receive unresolved user questions, identify the OpenClaw user, create a Supabase case, start an Agent workflow, notify staff when needed, and send final results back to the original robot conversation.

**Architecture:** Use a TypeScript Node service as the integration gateway because the Enterprise WeChat AI Bot SDK is Node-first and needs a long-running process for proactive `sendMessage`. Supabase stores identity mappings, cases, events, and Agent execution logs. LangGraph starts as a controlled workflow with stubbed tools, then grows into real diagnostic tools after the intake and notification loop is stable.

**Tech Stack:** TypeScript, Node.js, Fastify, Vitest, Supabase JS, Supabase SQL migrations, LangGraph JS, Enterprise WeChat AI Bot SDK, Enterprise WeChat app message API.

---

## Scope

Build MVP 1 only:

- Receive unresolved questions from the intelligent robot API/MCP plugin.
- Store the user, conversation, message, and case in Supabase.
- Resolve `wecom_userid` to `openclaw_user_id` through an identity map.
- If unbound, ask the user to bind their OpenClaw account.
- If bound, build a safe context snapshot for Agent use.
- Run a minimal LangGraph workflow with deterministic decision points.
- Notify staff through Enterprise WeChat self-built app if Agent cannot solve the case.
- Support final reply back to the original robot conversation through AI Bot `sendMessage`.

Out of scope for MVP 1:

- Direct SSH login to customer servers.
- Storing plaintext passwords.
- Automatic high-risk server changes.
- Full admin dashboard.
- Full production knowledge-base ingestion.

## File Structure

- Create: `package.json`
  - Defines scripts, dependencies, and dev tooling.
- Create: `tsconfig.json`
  - TypeScript compiler config.
- Create: `.env.example`
  - Documents required environment variables.
- Create: `src/server.ts`
  - Fastify app bootstrap.
- Create: `src/config/env.ts`
  - Validates environment variables.
- Create: `src/routes/wecom.ts`
  - HTTP endpoint called by the intelligent robot plugin.
- Create: `src/domain/cases.ts`
  - Case creation and state transition logic.
- Create: `src/domain/identity.ts`
  - Resolves Enterprise WeChat users to OpenClaw users.
- Create: `src/domain/context-builder.ts`
  - Builds sanitized Agent context snapshots.
- Create: `src/integrations/supabase.ts`
  - Supabase client factory.
- Create: `src/integrations/wecom-aibot.ts`
  - Adapter for AI Bot proactive replies.
- Create: `src/integrations/wecom-app-message.ts`
  - Adapter for staff notifications through Enterprise WeChat self-built app.
- Create: `src/agent/workflow.ts`
  - MVP LangGraph workflow.
- Create: `src/agent/tools.ts`
  - Safe tool interfaces and stub implementations.
- Create: `src/types.ts`
  - Shared request, case, identity, and Agent types.
- Create: `supabase/migrations/0001_agent_mvp.sql`
  - Database schema.
- Create: `tests/*.test.ts`
  - Unit tests for identity, case creation, context building, and notification decisions.
- Create: `docs/wecom-plugin-config.md`
  - How to configure the intelligent robot API/MCP plugin.

---

### Task 1: Project Skeleton

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `.env.example`
- Create: `src/server.ts`

- [ ] **Step 1: Write the failing smoke test**

Create `tests/server.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { buildServer } from "../src/server";

describe("server", () => {
  it("responds to health checks", async () => {
    const app = buildServer();
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ ok: true });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/server.test.ts`

Expected: FAIL because `package.json` / `src/server.ts` does not exist yet.

- [ ] **Step 3: Add minimal project files**

Create `package.json` with scripts:

```json
{
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/server.ts",
    "test": "vitest run",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@fastify/cors": "latest",
    "@supabase/supabase-js": "latest",
    "fastify": "latest",
    "zod": "latest"
  },
  "devDependencies": {
    "@types/node": "latest",
    "tsx": "latest",
    "typescript": "latest",
    "vitest": "latest"
  }
}
```

Create `src/server.ts`:

```ts
import Fastify from "fastify";

export function buildServer() {
  const app = Fastify({ logger: true });

  app.get("/health", async () => ({ ok: true }));

  return app;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const app = buildServer();
  const port = Number(process.env.PORT ?? 3000);
  await app.listen({ host: "0.0.0.0", port });
}
```

- [ ] **Step 4: Run test and typecheck**

Run:

```bash
npm install
npm test -- tests/server.test.ts
npm run typecheck
```

Expected: PASS.

---

### Task 2: Supabase Schema

**Files:**
- Create: `supabase/migrations/0001_agent_mvp.sql`
- Create: `src/types.ts`

- [ ] **Step 1: Write schema expectation notes**

Create `tests/schema-shape.test.ts` that reads the SQL file and checks for required table names:

```ts
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Supabase schema", () => {
  it("defines the required MVP tables", () => {
    const sql = readFileSync("supabase/migrations/0001_agent_mvp.sql", "utf8");
    for (const table of [
      "wecom_contacts",
      "openclaw_users",
      "user_identity_map",
      "support_cases",
      "case_events",
      "case_context_snapshots",
      "agent_runs",
      "notifications"
    ]) {
      expect(sql).toContain(`create table if not exists ${table}`);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/schema-shape.test.ts`

Expected: FAIL because migration file does not exist.

- [ ] **Step 3: Add migration**

Create tables:

```sql
create table if not exists wecom_contacts (
  id uuid primary key default gen_random_uuid(),
  wecom_userid text not null unique,
  wecom_chatid text,
  display_name text,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists openclaw_users (
  id uuid primary key default gen_random_uuid(),
  openclaw_user_id text not null unique,
  email text,
  phone text,
  company text,
  plan text,
  account_status text,
  profile jsonb not null default '{}',
  synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists user_identity_map (
  id uuid primary key default gen_random_uuid(),
  wecom_userid text not null references wecom_contacts(wecom_userid),
  openclaw_user_id text not null references openclaw_users(openclaw_user_id),
  bind_status text not null default 'active',
  bound_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (wecom_userid, openclaw_user_id)
);

create table if not exists support_cases (
  id uuid primary key default gen_random_uuid(),
  case_no text not null unique,
  wecom_userid text not null,
  wecom_chatid text,
  openclaw_user_id text,
  title text not null,
  original_message text not null,
  status text not null default 'received',
  priority text not null default 'normal',
  category text not null default 'unknown',
  resolution text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists case_events (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references support_cases(id),
  event_type text not null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists case_context_snapshots (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references support_cases(id),
  context jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists agent_runs (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references support_cases(id),
  agent_name text not null,
  status text not null,
  input jsonb not null default '{}',
  output jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  case_id uuid references support_cases(id),
  channel text not null,
  recipient text not null,
  status text not null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
```

- [ ] **Step 4: Run test**

Run: `npm test -- tests/schema-shape.test.ts`

Expected: PASS.

---

### Task 3: Receive Unhandled Issues From WeCom Plugin

**Files:**
- Create: `src/routes/wecom.ts`
- Modify: `src/server.ts`
- Create: `src/domain/cases.ts`
- Test: `tests/wecom-route.test.ts`

- [ ] **Step 1: Write failing route test**

```ts
import { describe, expect, it } from "vitest";
import { buildServer } from "../src/server";

describe("POST /api/wecom/unhandled-issue", () => {
  it("creates a case and returns an acknowledgement", async () => {
    const app = buildServer({
      caseService: {
        createFromWecomIssue: async () => ({
          caseNo: "OC-20260508-0001",
          status: "received"
        })
      }
    });

    const response = await app.inject({
      method: "POST",
      url: "/api/wecom/unhandled-issue",
      payload: {
        wecom_userid: "zhangsan",
        wecom_chatid: "zhangsan",
        question: "OpenClaw 插件启动失败",
        reason: "机器人无法确定答案"
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      ok: true,
      case_no: "OC-20260508-0001",
      message: "问题已记录，处理完成后会在当前对话同步结果。"
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/wecom-route.test.ts`

Expected: FAIL because route is missing.

- [ ] **Step 3: Implement route and validation**

Validate required fields:

```ts
{
  wecom_userid: string;
  wecom_chatid?: string;
  question: string;
  reason?: string;
  context?: Record<string, unknown>;
}
```

Return the acknowledgement that the intelligent robot can show to the user.

- [ ] **Step 4: Run tests**

Run:

```bash
npm test -- tests/wecom-route.test.ts
npm run typecheck
```

Expected: PASS.

---

### Task 4: Identity Resolution

**Files:**
- Create: `src/domain/identity.ts`
- Test: `tests/identity.test.ts`

- [ ] **Step 1: Write failing tests**

Cover:

- Bound WeCom user resolves to `openclaw_user_id`.
- Unbound WeCom user returns `requires_binding`.
- Disabled binding returns `requires_binding`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/identity.test.ts`

Expected: FAIL.

- [ ] **Step 3: Implement identity service**

Interface:

```ts
export type IdentityResolution =
  | { status: "bound"; wecomUserId: string; openclawUserId: string }
  | { status: "requires_binding"; wecomUserId: string };

export async function resolveIdentity(
  repo: IdentityRepository,
  wecomUserId: string
): Promise<IdentityResolution> {
  const binding = await repo.findActiveBindingByWecomUserId(wecomUserId);
  if (!binding) return { status: "requires_binding", wecomUserId };
  return {
    status: "bound",
    wecomUserId,
    openclawUserId: binding.openclawUserId
  };
}
```

- [ ] **Step 4: Run tests**

Run: `npm test -- tests/identity.test.ts`

Expected: PASS.

---

### Task 5: Context Builder

**Files:**
- Create: `src/domain/context-builder.ts`
- Test: `tests/context-builder.test.ts`

- [ ] **Step 1: Write failing tests**

Verify:

- Context includes user profile, server metadata, recent cases, and recent errors.
- Sensitive fields are removed.
- Passwords, SSH keys, and tokens never appear in the Agent context.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/context-builder.test.ts`

Expected: FAIL.

- [ ] **Step 3: Implement sanitizer**

Reject keys matching:

```ts
["password", "secret", "token", "privateKey", "sshKey", "apiKey"]
```

Keep safe server fields:

```ts
serverName, ip, port, os, status, credentialRef
```

Do not expose actual credential values.

- [ ] **Step 4: Run tests**

Run: `npm test -- tests/context-builder.test.ts`

Expected: PASS.

---

### Task 6: MVP Agent Workflow

**Files:**
- Create: `src/agent/workflow.ts`
- Create: `src/agent/tools.ts`
- Test: `tests/agent-workflow.test.ts`

- [ ] **Step 1: Write failing tests**

Cover:

- Known FAQ-like issue resolves with an answer.
- Missing identity returns `need_binding`.
- Unknown issue escalates to staff.
- High-risk request escalates to staff.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/agent-workflow.test.ts`

Expected: FAIL.

- [ ] **Step 3: Implement deterministic MVP workflow**

Start with deterministic nodes:

```text
intake -> classify -> maybe_answer -> maybe_escalate -> report
```

Do not add direct server command execution in MVP 1.

- [ ] **Step 4: Run tests**

Run: `npm test -- tests/agent-workflow.test.ts`

Expected: PASS.

---

### Task 7: Staff Notification Through Enterprise WeChat

**Files:**
- Create: `src/integrations/wecom-app-message.ts`
- Test: `tests/wecom-app-message.test.ts`

- [ ] **Step 1: Write failing tests**

Verify payload generation:

```json
{
  "touser": "staff_a|staff_b",
  "msgtype": "textcard",
  "agentid": 1000002,
  "textcard": {
    "title": "OpenClaw 新问题待处理",
    "description": "...",
    "url": "https://...",
    "btntxt": "查看工单"
  }
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/wecom-app-message.test.ts`

Expected: FAIL.

- [ ] **Step 3: Implement payload builder**

Keep HTTP sender behind an interface so tests do not call Enterprise WeChat.

- [ ] **Step 4: Run tests**

Run: `npm test -- tests/wecom-app-message.test.ts`

Expected: PASS.

---

### Task 8: User Reply Through AI Bot

**Files:**
- Create: `src/integrations/wecom-aibot.ts`
- Test: `tests/wecom-aibot.test.ts`

- [ ] **Step 1: Write failing tests**

Verify:

- Single chat uses `wecom_userid` as chat target.
- Group chat uses `wecom_chatid`.
- Final user reply includes case number and resolution.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/wecom-aibot.test.ts`

Expected: FAIL.

- [ ] **Step 3: Implement adapter interface**

```ts
export interface WecomAiBotClient {
  sendMessage(chatId: string, body: unknown): Promise<void>;
}

export async function sendCaseReply(
  client: WecomAiBotClient,
  target: { wecomUserId: string; wecomChatId?: string },
  message: string
) {
  await client.sendMessage(target.wecomChatId ?? target.wecomUserId, {
    msgtype: "text",
    text: { content: message }
  });
}
```

- [ ] **Step 4: Run tests**

Run: `npm test -- tests/wecom-aibot.test.ts`

Expected: PASS.

---

### Task 9: End-to-End MVP Flow Without Real External Calls

**Files:**
- Test: `tests/mvp-flow.test.ts`
- Modify: `src/routes/wecom.ts`
- Modify: `src/domain/cases.ts`

- [ ] **Step 1: Write failing integration test**

Simulate:

```text
POST unresolved issue
-> identity found
-> case created
-> context built
-> Agent escalates
-> staff notification requested
-> acknowledgement returned
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/mvp-flow.test.ts`

Expected: FAIL.

- [ ] **Step 3: Wire services together with dependency injection**

`buildServer()` should accept service overrides for tests.

- [ ] **Step 4: Run full test suite**

Run:

```bash
npm test
npm run typecheck
```

Expected: PASS.

---

### Task 10: Configuration Docs

**Files:**
- Create: `docs/wecom-plugin-config.md`
- Modify: `.env.example`

- [ ] **Step 1: Document required Enterprise WeChat settings**

Include:

```text
WECOM_CORP_ID
WECOM_APP_AGENT_ID
WECOM_APP_SECRET
WECOM_AIBOT_ID
WECOM_AIBOT_SECRET
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
OPENCLAW_ADMIN_BASE_URL
STAFF_DEFAULT_USERIDS
```

- [ ] **Step 2: Document intelligent robot plugin request**

Plugin endpoint:

```text
POST https://your-domain.com/api/wecom/unhandled-issue
```

Payload:

```json
{
  "wecom_userid": "{{user_id}}",
  "wecom_chatid": "{{chat_id}}",
  "question": "{{user_question}}",
  "reason": "{{reason}}",
  "context": {}
}
```

- [ ] **Step 3: Document robot prompt rule**

Add to robot role:

```text
当你无法基于知识库给出确定答案，或问题需要进一步排查、执行任务、访问用户上下文或人工确认时，不要编造答案。你必须调用 record_unhandled_issue 工具记录问题，并告知用户：问题已记录，处理完成后会在当前对话同步结果。
```

- [ ] **Step 4: Review docs**

Confirm the docs explain:

- How to configure the plugin.
- How to bind WeCom user to OpenClaw user.
- How staff notifications work.
- How final replies are sent back.

---

## Deployment Order

1. Build and test local Fastify service.
2. Create Supabase project and run migration.
3. Deploy backend to a public HTTPS service.
4. Configure intelligent robot API/MCP plugin to call `/api/wecom/unhandled-issue`.
5. Test with one internal WeCom user.
6. Add one identity binding manually.
7. Send a test unresolved question.
8. Confirm Supabase case creation.
9. Confirm staff notification.
10. Confirm final reply back to the original AI Bot conversation.

## Security Rules

- Never store plaintext server passwords in Supabase.
- Store only `credential_ref` for credentials.
- Agent must not see secret values.
- Server commands must go through a Tool Gateway.
- Destructive or high-risk operations require staff approval.
- Every Agent action and tool call must be logged.

## MVP Acceptance Criteria

- A robot plugin request creates a Supabase case.
- Bound users are resolved to OpenClaw users.
- Unbound users receive a binding-needed response.
- Agent workflow runs and records a decision.
- Unknown or high-risk cases notify staff by Enterprise WeChat app message.
- Final replies can be sent through AI Bot `sendMessage`.
- Tests pass with no external network calls.

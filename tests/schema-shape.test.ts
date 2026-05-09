import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Supabase schema", () => {
  it("enables pgcrypto for gen_random_uuid", () => {
    const sql = readFileSync("supabase/migrations/0001_agent_mvp.sql", "utf8");

    expect(sql).toContain("create extension if not exists pgcrypto");
    expect(sql).not.toContain("deal-openclaw-agent");
  });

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

  it("constrains operational statuses to known values", () => {
    const sql = readSchema();

    expectTableSqlToContain(
      sql,
      "support_cases",
      "constraint chk_support_cases_status check (status in ('received', 'pending_binding', 'pending_staff', 'resolved', 'closed'))"
    );
    expectTableSqlToContain(
      sql,
      "support_cases",
      "constraint chk_support_cases_priority check (priority in ('low', 'normal', 'high', 'urgent'))"
    );
    expectTableSqlToContain(
      sql,
      "user_identity_map",
      "constraint chk_user_identity_map_bind_status check (bind_status in ('active', 'disabled'))"
    );
    expectTableSqlToContain(
      sql,
      "agent_runs",
      "constraint chk_agent_runs_status check (status in ('completed', 'failed'))"
    );
    expectTableSqlToContain(
      sql,
      "notifications",
      "constraint chk_notifications_status check (status in ('pending', 'sent', 'failed'))"
    );
  });

  it("keeps updated_at current for mutable tables", () => {
    const sql = readSchema();

    expectSqlToContain(sql, "create or replace function set_updated_at()");

    for (const table of [
      "wecom_contacts",
      "openclaw_users",
      "user_identity_map",
      "support_cases",
      "agent_runs"
    ]) {
      expectTableSqlToContain(sql, table, "updated_at timestamptz not null default now()");
      expectSqlToContain(sql, `drop trigger if exists set_${table}_updated_at on ${table}`);
      expectSqlToContain(sql, `before update on ${table}`);
      expectSqlToContain(sql, "execute function set_updated_at()");
    }
  });

  it("indexes common production lookup paths", () => {
    const sql = readSchema();

    for (const indexStatement of [
      "create index if not exists idx_support_cases_status_created_at on support_cases(status, created_at desc)",
      "create index if not exists idx_support_cases_wecom_chatid on support_cases(wecom_chatid)",
      "create index if not exists idx_case_events_case_id_created_at on case_events(case_id, created_at desc)",
      "create index if not exists idx_case_context_snapshots_case_id_created_at on case_context_snapshots(case_id, created_at desc)"
    ]) {
      expectSqlToContain(sql, indexStatement);
    }
  });

  it("cascades case deletes to case-owned records", () => {
    const sql = readSchema();

    for (const table of ["case_events", "case_context_snapshots", "agent_runs"]) {
      expectTableSqlToContain(
        sql,
        table,
        "case_id uuid not null references support_cases(id) on delete cascade"
      );
    }

    expectTableSqlToContain(
      sql,
      "notifications",
      "case_id uuid references support_cases(id) on delete cascade"
    );
  });
});

function readSchema() {
  return readFileSync("supabase/migrations/0001_agent_mvp.sql", "utf8");
}

function expectSqlToContain(sql: string, expected: string) {
  expect(normalizeSql(sql)).toContain(normalizeSql(expected));
}

function expectTableSqlToContain(sql: string, table: string, expected: string) {
  expect(normalizeSql(tableSql(sql, table))).toContain(normalizeSql(expected));
}

function tableSql(sql: string, table: string) {
  const tableExpression = new RegExp(`create table if not exists ${table} \\((.*?)\\n\\);`, "is");
  const match = tableExpression.exec(sql);

  expect(match?.[0], `Missing table definition for ${table}`).toBeTruthy();

  return match?.[0] ?? "";
}

function normalizeSql(sql: string) {
  return sql.replace(/\s+/g, " ").trim().toLowerCase();
}

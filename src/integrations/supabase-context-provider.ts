import { buildCaseContext } from "../domain/context-builder.js";
import type { ContextProvider } from "../domain/issue-processor.js";
import type { JsonObject } from "../types.js";

interface SupabaseResult<T> {
  data: T;
  error: { message: string } | null;
}

interface SupabaseSingleQuery<T> {
  eq(field: string, value: string): SupabaseSingleQuery<T>;
  maybeSingle(): PromiseLike<SupabaseResult<T | null>>;
}

interface SupabaseListQuery<T> {
  eq(field: string, value: string): SupabaseListQuery<T>;
  order(field: string, options?: { ascending?: boolean }): SupabaseListQuery<T>;
  limit(count: number): SupabaseListQuery<T>;
  then(resolve: (value: SupabaseResult<T[]>) => unknown): PromiseLike<unknown>;
}

interface SupabaseContextTable<T> {
  select(columns: string): SupabaseSingleQuery<T> | SupabaseListQuery<T>;
}

export interface SupabaseContextClientLike {
  from(table: string): SupabaseContextTable<any>;
}

interface OpenClawUserRow {
  openclaw_user_id: string;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
  plan?: string | null;
  account_status?: string | null;
  profile?: JsonObject | null;
}

interface SupportCaseRow {
  case_no: string;
  title: string;
  status: string;
  priority: string;
  category: string;
  resolution?: string | null;
}

interface CaseEventRow {
  event_type: string;
  payload?: JsonObject | null;
}

export class SupabaseContextProvider implements ContextProvider {
  constructor(private readonly client: SupabaseContextClientLike) {}

  async buildForUser(openclawUserId: string) {
    const user = await this.loadUser(openclawUserId);
    const recentCases = await this.loadRecentCases(openclawUserId);
    const recentEvents = await this.loadRecentEvents(openclawUserId);
    const profile = user?.profile ?? {};
    const servers = Array.isArray(profile.servers) ? profile.servers : [];

    return buildCaseContext({
      user: {
        openclawUserId,
        ...(user?.email ? { email: user.email } : {}),
        ...(user?.phone ? { phone: user.phone } : {}),
        ...(user?.company ? { company: user.company } : {}),
        ...(user?.plan ? { plan: user.plan } : {}),
        ...(user?.account_status ? { accountStatus: user.account_status } : {})
      },
      servers: servers.filter(isJsonObject),
      recentCases: recentCases.map((item) => ({
        caseNo: item.case_no,
        title: item.title,
        status: item.status,
        priority: item.priority,
        category: item.category,
        ...(item.resolution ? { resolution: item.resolution } : {})
      })),
      recentErrors: recentEvents.map((item) => ({
        eventType: item.event_type,
        ...(isJsonObject(item.payload) ? item.payload : {})
      }))
    });
  }

  private async loadUser(openclawUserId: string) {
    const query = this.client
      .from("openclaw_users")
      .select("openclaw_user_id, email, phone, company, plan, account_status, profile") as SupabaseSingleQuery<OpenClawUserRow>;
    const { data, error } = await query.eq("openclaw_user_id", openclawUserId).maybeSingle();

    if (error) {
      throw new Error(`Failed to load OpenClaw user context: ${error.message}`);
    }

    return data;
  }

  private async loadRecentCases(openclawUserId: string) {
    const query = this.client
      .from("support_cases")
      .select("case_no, title, status, priority, category, resolution") as SupabaseListQuery<SupportCaseRow>;
    const { data, error } = await query
      .eq("openclaw_user_id", openclawUserId)
      .order("created_at", { ascending: false })
      .limit(5);

    if (error) {
      throw new Error(`Failed to load recent support cases: ${error.message}`);
    }

    return data;
  }

  private async loadRecentEvents(openclawUserId: string) {
    const query = this.client
      .from("case_events")
      .select("event_type, payload") as SupabaseListQuery<CaseEventRow>;
    const { data, error } = await query
      .eq("payload->>openclaw_user_id", openclawUserId)
      .order("created_at", { ascending: false })
      .limit(5);

    if (error) {
      return [];
    }

    return data;
  }
}

function isJsonObject(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

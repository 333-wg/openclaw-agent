import type { IdentityRepository, UserBinding } from "../domain/identity.js";

interface UserIdentityMapRow {
  wecom_userid: string;
  openclaw_user_id: string;
  bind_status: "active" | "disabled";
}

interface SupabaseIdentityResult {
  data: UserIdentityMapRow | null;
  error: { message: string } | null;
}

interface SupabaseIdentityQuery {
  eq(field: string, value: string): SupabaseIdentityQuery;
  maybeSingle(): PromiseLike<SupabaseIdentityResult>;
}

interface SupabaseIdentityTable {
  select(columns: string): SupabaseIdentityQuery;
}

export interface SupabaseIdentityClientLike {
  from(table: string): SupabaseIdentityTable;
}

export class SupabaseIdentityRepository implements IdentityRepository {
  constructor(private readonly client: SupabaseIdentityClientLike) {}

  async findActiveBindingByWecomUserId(wecomUserId: string): Promise<UserBinding | null> {
    const { data, error } = await this.client
      .from("user_identity_map")
      .select("wecom_userid, openclaw_user_id, bind_status")
      .eq("wecom_userid", wecomUserId)
      .eq("bind_status", "active")
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to load identity binding: ${error.message}`);
    }

    if (!data) {
      return null;
    }

    return {
      wecomUserId: data.wecom_userid,
      openclawUserId: data.openclaw_user_id,
      bindStatus: data.bind_status
    };
  }
}

import type { SupabaseClient } from "@supabase/supabase-js";
import type { IdentityBindingRepository } from "../domain/identity-binding.js";
import type { JsonObject } from "../types.js";

export class SupabaseIdentityBindingRepository implements IdentityBindingRepository {
  constructor(private readonly client: SupabaseClient) {}

  async upsertWecomContact(contact: { wecomUserId: string; wecomChatId?: string }): Promise<void> {
    const { error } = await this.client.from("wecom_contacts").upsert(
      {
        wecom_userid: contact.wecomUserId,
        wecom_chatid: contact.wecomChatId,
        last_seen_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      },
      { onConflict: "wecom_userid" }
    );

    if (error) {
      throw new Error(`Failed to upsert WeCom contact for binding: ${error.message}`);
    }
  }

  async upsertOpenClawUser(record: {
    openclawUserId: string;
    email?: string;
    phone?: string;
    company?: string;
    plan?: string;
    accountStatus?: string;
    profile: JsonObject;
  }): Promise<void> {
    const { error } = await this.client.from("openclaw_users").upsert(
      {
        openclaw_user_id: record.openclawUserId,
        email: record.email,
        phone: record.phone,
        company: record.company,
        plan: record.plan,
        account_status: record.accountStatus,
        profile: record.profile,
        synced_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      },
      { onConflict: "openclaw_user_id" }
    );

    if (error) {
      throw new Error(`Failed to upsert OpenClaw user for binding: ${error.message}`);
    }
  }

  async upsertIdentityBinding(record: { wecomUserId: string; openclawUserId: string }): Promise<void> {
    const { error } = await this.client.from("user_identity_map").upsert(
      {
        wecom_userid: record.wecomUserId,
        openclaw_user_id: record.openclawUserId,
        bind_status: "active",
        bound_at: new Date().toISOString(),
        last_seen_at: new Date().toISOString()
      },
      { onConflict: "wecom_userid,openclaw_user_id" }
    );

    if (error) {
      throw new Error(`Failed to upsert identity binding: ${error.message}`);
    }
  }
}
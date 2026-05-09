import type {
  CaseDatabase,
  CaseEventRecord,
  CaseStatusUpdate,
  InsertedSupportCase,
  WecomContactRecord
} from "../domain/cases.js";
import type { SupportCase } from "../types.js";

interface SupabaseResult<T> {
  data: T | null;
  error: { message: string } | null;
}

interface SupabaseInsertQuery<T> {
  select(columns?: string): {
    single(): PromiseLike<SupabaseResult<T>>;
  };
}

interface SupabaseUpdateQuery<T> {
  eq(field: string, value: string): {
    select(columns?: string): {
      single(): PromiseLike<SupabaseResult<T>>;
    };
  };
}

interface SupabaseTableLike {
  upsert(payload: unknown, options?: unknown): PromiseLike<SupabaseResult<unknown>>;
  insert<T = unknown>(payload: unknown): SupabaseInsertQuery<T>;
  update<T = unknown>(payload: unknown): SupabaseUpdateQuery<T>;
}

export interface SupabaseClientLike {
  from(table: string): SupabaseTableLike;
}

export class SupabaseCaseDatabase implements CaseDatabase {
  constructor(private readonly client: SupabaseClientLike) {}

  async upsertWecomContact(contact: WecomContactRecord): Promise<void> {
    const { error } = await this.client.from("wecom_contacts").upsert(
      {
        wecom_userid: contact.wecomUserId,
        wecom_chatid: contact.wecomChatId
      },
      { onConflict: "wecom_userid" }
    );

    if (error) {
      throw new Error(`Failed to upsert WeCom contact: ${error.message}`);
    }
  }

  async insertSupportCase(supportCase: SupportCase): Promise<InsertedSupportCase> {
    const { data, error } = await this.client
      .from("support_cases")
      .insert<InsertedSupportCaseRow>({
        case_no: supportCase.caseNo,
        wecom_userid: supportCase.wecomUserId,
        wecom_chatid: supportCase.wecomChatId,
        openclaw_user_id: supportCase.openclawUserId,
        title: supportCase.title,
        original_message: supportCase.originalMessage,
        status: supportCase.status,
        priority: supportCase.priority,
        category: supportCase.category
      })
      .select("id, case_no")
      .single();

    if (error) {
      throw new Error(`Failed to insert support case: ${error.message}`);
    }

    if (!data) {
      throw new Error("Failed to insert support case: missing inserted row");
    }

    return {
      id: data.id,
      caseNo: data.case_no
    };
  }

  async updateSupportCase(update: CaseStatusUpdate): Promise<void> {
    const { error } = await this.client
      .from("support_cases")
      .update({
        status: update.status,
        ...(update.category ? { category: update.category } : {}),
        ...(update.priority ? { priority: update.priority } : {}),
        ...(update.resolution ? { resolution: update.resolution } : {})
      })
      .eq("id", update.caseId)
      .select("id")
      .single();

    if (error) {
      throw new Error(`Failed to update support case: ${error.message}`);
    }
  }

  async insertCaseEvent(event: CaseEventRecord): Promise<void> {
    const { error } = await this.client
      .from("case_events")
      .insert({
        case_id: event.caseId,
        event_type: event.eventType,
        payload: event.payload
      })
      .select("id")
      .single();

    if (error) {
      throw new Error(`Failed to insert case event: ${error.message}`);
    }
  }
}

interface InsertedSupportCaseRow {
  id: string;
  case_no: string;
}

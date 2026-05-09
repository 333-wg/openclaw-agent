import {
  CaseNotFoundError,
  type CaseResolutionRepository,
  type CaseResolvedEventRecord,
  type ResolvedCaseRecord,
  type ResolveCaseInput
} from "../domain/case-resolution.js";

interface SupabaseResult<T> {
  data: T | null;
  error: { message: string } | null;
}

interface SupabaseMaybeSingleQuery<T> {
  eq(field: string, value: string): {
    select(columns?: string): {
      maybeSingle(): PromiseLike<SupabaseResult<T>>;
    };
  };
}

interface SupabaseInsertQuery<T> {
  select(columns?: string): {
    single(): PromiseLike<SupabaseResult<T>>;
  };
}

interface SupabaseCaseResolutionTableLike {
  update<T = unknown>(payload: unknown): SupabaseMaybeSingleQuery<T>;
  insert<T = unknown>(payload: unknown): SupabaseInsertQuery<T>;
}

export interface SupabaseCaseResolutionClientLike {
  from(table: string): SupabaseCaseResolutionTableLike;
}

export class SupabaseCaseResolutionRepository implements CaseResolutionRepository {
  constructor(private readonly client: SupabaseCaseResolutionClientLike) {}

  async resolveCase(
    input: Pick<ResolveCaseInput, "caseNo" | "resolution">
  ): Promise<ResolvedCaseRecord> {
    const { data, error } = await this.client
      .from("support_cases")
      .update<ResolvedSupportCaseRow>({
        status: "resolved",
        resolution: input.resolution
      })
      .eq("case_no", input.caseNo)
      .select("id, case_no, wecom_userid, wecom_chatid, resolution")
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to resolve support case: ${error.message}`);
    }

    if (!data) {
      throw new CaseNotFoundError(input.caseNo);
    }

    return {
      id: data.id,
      caseNo: data.case_no,
      wecomUserId: data.wecom_userid,
      wecomChatId: data.wecom_chatid ?? undefined,
      resolution: data.resolution
    };
  }

  async recordCaseResolvedEvent(record: CaseResolvedEventRecord): Promise<void> {
    const { error } = await this.client
      .from("case_events")
      .insert({
        case_id: record.caseId,
        event_type: "case_resolved",
        payload: {
          resolution: record.resolution,
          operator_userid: record.operatorUserId
        }
      })
      .select("id")
      .single();

    if (error) {
      throw new Error(`Failed to insert case resolved event: ${error.message}`);
    }
  }
}

interface ResolvedSupportCaseRow {
  id: string;
  case_no: string;
  wecom_userid: string;
  wecom_chatid: string | null;
  resolution: string;
}

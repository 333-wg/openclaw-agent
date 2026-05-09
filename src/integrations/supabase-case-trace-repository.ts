import type {
  AgentRunRecord,
  CaseContextSnapshotRecord,
  CaseTraceRecorder
} from "../domain/case-trace.js";

interface SupabaseResult<T> {
  data: T | null;
  error: { message: string } | null;
}

interface SupabaseInsertQuery<T> {
  select(columns?: string): {
    single(): PromiseLike<SupabaseResult<T>>;
  };
}

interface SupabaseCaseTraceTableLike {
  insert<T = unknown>(payload: unknown): SupabaseInsertQuery<T>;
}

export interface SupabaseCaseTraceClientLike {
  from(table: string): SupabaseCaseTraceTableLike;
}

export class SupabaseCaseTraceRepository implements CaseTraceRecorder {
  constructor(private readonly client: SupabaseCaseTraceClientLike) {}

  async recordContextSnapshot(record: CaseContextSnapshotRecord): Promise<void> {
    const { error } = await this.client
      .from("case_context_snapshots")
      .insert({
        case_id: record.caseId,
        context: record.context
      })
      .select("id")
      .single();

    if (error) {
      throw new Error(`Failed to insert case context snapshot: ${error.message}`);
    }
  }

  async recordAgentRun(record: AgentRunRecord): Promise<void> {
    const { error } = await this.client
      .from("agent_runs")
      .insert({
        case_id: record.caseId,
        agent_name: record.agentName,
        status: record.status,
        input: record.input,
        output: record.output
      })
      .select("id")
      .single();

    if (error) {
      throw new Error(`Failed to insert Agent run: ${error.message}`);
    }
  }
}

import type { JsonObject } from "../types.js";

export interface CaseContextSnapshotRecord {
  caseId: string;
  context: JsonObject;
}

export interface AgentRunRecord {
  caseId: string;
  agentName: string;
  status: "completed" | "failed";
  input: JsonObject;
  output: JsonObject;
}

export interface CaseTraceRecorder {
  recordContextSnapshot(record: CaseContextSnapshotRecord): Promise<void>;
  recordAgentRun(record: AgentRunRecord): Promise<void>;
}

export class NoopCaseTraceRecorder implements CaseTraceRecorder {
  async recordContextSnapshot(): Promise<void> {
    return undefined;
  }

  async recordAgentRun(): Promise<void> {
    return undefined;
  }
}

import type { CaseCreationResult, SupportCase, WecomUnhandledIssueRequest } from "../types.js";

export interface CaseService {
  createFromWecomIssue(issue: WecomUnhandledIssueRequest): Promise<CaseCreationResult>;
  updateCaseStatus(update: CaseStatusUpdate): Promise<void>;
}

export interface WecomContactRecord {
  wecomUserId: string;
  wecomChatId?: string;
}

export interface InsertedSupportCase {
  id: string;
  caseNo: string;
}

export interface CaseEventRecord {
  caseId: string;
  eventType: string;
  payload: Record<string, unknown>;
}

export interface CaseStatusUpdate {
  caseId: string;
  status: string;
  category?: string;
  priority?: string;
  resolution?: string;
}

export interface CaseDatabase {
  upsertWecomContact(contact: WecomContactRecord): Promise<void>;
  insertSupportCase(supportCase: SupportCase): Promise<InsertedSupportCase>;
  updateSupportCase(update: CaseStatusUpdate): Promise<void>;
  insertCaseEvent(event: CaseEventRecord): Promise<void>;
}

export interface CaseServiceOptions {
  now?: () => Date;
  nextSequence?: () => number;
}

export class InMemoryCaseService implements CaseService {
  async createFromWecomIssue(_issue: WecomUnhandledIssueRequest): Promise<CaseCreationResult> {
    return {
      caseId: "case_uuid_1",
      caseNo: `OC-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-0001`,
      status: "received"
    };
  }

  async updateCaseStatus(): Promise<void> {
    return undefined;
  }
}

export class SupabaseCaseService implements CaseService {
  private readonly now: () => Date;
  private readonly nextSequence: () => number;

  constructor(
    private readonly database: CaseDatabase,
    options: CaseServiceOptions = {}
  ) {
    this.now = options.now ?? (() => new Date());
    this.nextSequence = options.nextSequence ?? (() => Math.floor(Math.random() * 10_000));
  }

  async createFromWecomIssue(issue: WecomUnhandledIssueRequest): Promise<CaseCreationResult> {
    const caseNo = this.createCaseNo();
    const title = issue.question.trim().slice(0, 80);

    await this.database.upsertWecomContact({
      wecomUserId: issue.wecom_userid,
      wecomChatId: issue.wecom_chatid
    });

    const supportCase = await this.database.insertSupportCase({
      caseNo,
      wecomUserId: issue.wecom_userid,
      wecomChatId: issue.wecom_chatid,
      title,
      originalMessage: issue.question,
      status: "received",
      priority: "normal",
      category: "unknown"
    });

    await this.database.insertCaseEvent({
      caseId: supportCase.id,
      eventType: "wecom_issue_received",
      payload: {
        reason: issue.reason,
        context: issue.context ?? {}
      }
    });

    return {
      caseId: supportCase.id,
      caseNo: supportCase.caseNo,
      status: "received"
    };
  }

  async updateCaseStatus(update: CaseStatusUpdate): Promise<void> {
    await this.database.updateSupportCase(update);
    await this.database.insertCaseEvent({
      caseId: update.caseId,
      eventType: "case_status_updated",
      payload: {
        status: update.status,
        ...(update.category ? { category: update.category } : {}),
        ...(update.priority ? { priority: update.priority } : {}),
        ...(update.resolution ? { resolution: update.resolution } : {})
      }
    });
  }

  private createCaseNo() {
    const date = this.now().toISOString().slice(0, 10).replaceAll("-", "");
    const sequence = String(this.nextSequence()).padStart(4, "0");
    return `OC-${date}-${sequence}`;
  }
}

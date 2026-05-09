export type JsonObject = Record<string, unknown>;

export interface WecomUnhandledIssueRequest {
  wecom_userid: string;
  wecom_chatid?: string;
  question: string;
  reason?: string;
  context?: JsonObject;
}

export interface SupportCase {
  id?: string;
  caseNo: string;
  wecomUserId: string;
  wecomChatId?: string;
  openclawUserId?: string;
  title: string;
  originalMessage: string;
  status: string;
  priority: string;
  category: string;
}

export interface CaseCreationResult {
  caseId?: string;
  caseNo: string;
  status: string;
}

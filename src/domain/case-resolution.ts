import {
  createCaseReplyMessage,
  sendCaseReply,
  type WecomAiBotClient
} from "../integrations/wecom-aibot.js";

export interface ResolveCaseInput {
  caseNo: string;
  resolution: string;
  operatorUserId?: string;
}

export interface ResolveCaseResult {
  ok: true;
  caseNo: string;
  message: string;
}

export interface CaseResolver {
  resolveCase(input: ResolveCaseInput): Promise<ResolveCaseResult>;
}

export interface ResolvedCaseRecord {
  id: string;
  caseNo: string;
  wecomUserId: string;
  wecomChatId?: string;
  resolution: string;
}

export interface CaseResolvedEventRecord {
  caseId: string;
  resolution: string;
  operatorUserId?: string;
}

export interface CaseResolutionRepository {
  resolveCase(input: Pick<ResolveCaseInput, "caseNo" | "resolution">): Promise<ResolvedCaseRecord>;
  recordCaseResolvedEvent(record: CaseResolvedEventRecord): Promise<void>;
}

export class CaseNotFoundError extends Error {
  constructor(readonly caseNo: string) {
    super(`Case not found: ${caseNo}`);
    this.name = "CaseNotFoundError";
  }
}

export class CaseResolutionService implements CaseResolver {
  constructor(
    private readonly repository: CaseResolutionRepository,
    private readonly aiBotClient: WecomAiBotClient
  ) {}

  async resolveCase(input: ResolveCaseInput): Promise<ResolveCaseResult> {
    const resolvedCase = await this.repository.resolveCase({
      caseNo: input.caseNo,
      resolution: input.resolution
    });
    const message = createCaseReplyMessage({
      caseNo: resolvedCase.caseNo,
      resolution: resolvedCase.resolution
    });

    await this.repository.recordCaseResolvedEvent({
      caseId: resolvedCase.id,
      resolution: resolvedCase.resolution,
      operatorUserId: input.operatorUserId
    });
    await sendCaseReply(
      this.aiBotClient,
      {
        wecomUserId: resolvedCase.wecomUserId,
        wecomChatId: resolvedCase.wecomChatId
      },
      message
    );

    return {
      ok: true,
      caseNo: resolvedCase.caseNo,
      message
    };
  }
}

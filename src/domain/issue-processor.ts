import { runAgentWorkflow, type AgentWorkflowResult } from "../agent/workflow.js";
import { createBindingUserMessage } from "../agent/tools.js";
import { NoopCaseTraceRecorder, type CaseTraceRecorder } from "./case-trace.js";
import type { CaseService, CaseStatusUpdate } from "./cases.js";
import type { CaseContextSnapshot } from "./context-builder.js";
import type { IdentityBindingService } from "./identity-binding.js";
import { resolveIdentity, type IdentityRepository, type IdentityResolution } from "./identity.js";
import type { JsonObject, WecomUnhandledIssueRequest } from "../types.js";

export type { IdentityBindingService } from "./identity-binding.js";

export interface IssueProcessResult {
  ok: true;
  caseNo: string;
  message: string;
  decision: AgentWorkflowResult["decision"];
}

export interface UnhandledIssueProcessor {
  processUnhandledIssue(issue: WecomUnhandledIssueRequest): Promise<IssueProcessResult>;
}

export interface ContextProvider {
  buildForUser(openclawUserId: string): Promise<CaseContextSnapshot>;
}

export interface AgentRunner {
  run(input: {
    question: string;
    identity: IdentityResolution;
    context: JsonObject;
  }): Promise<AgentWorkflowResult>;
}

export interface StaffNotification {
  caseNo: string;
  wecomUserId: string;
  question: string;
  summary: string;
}

export interface StaffNotifier {
  notify(message: StaffNotification): Promise<void>;
}

export interface IssueProcessorDependencies {
  caseService: CaseService;
  identityRepository: IdentityRepository;
  contextProvider: ContextProvider;
  caseTraceRecorder?: CaseTraceRecorder;
  identityBindingService?: IdentityBindingService;
  agentRunner?: AgentRunner;
  staffNotifier: StaffNotifier;
}

export class IssueProcessor implements UnhandledIssueProcessor {
  private readonly agentRunner: AgentRunner;
  private readonly caseTraceRecorder: CaseTraceRecorder;

  constructor(private readonly dependencies: IssueProcessorDependencies) {
    this.agentRunner =
      dependencies.agentRunner ??
      ({
        run: runAgentWorkflow
      } satisfies AgentRunner);
    this.caseTraceRecorder = dependencies.caseTraceRecorder ?? new NoopCaseTraceRecorder();
  }

  async processUnhandledIssue(issue: WecomUnhandledIssueRequest): Promise<IssueProcessResult> {
    const createdCase = await this.dependencies.caseService.createFromWecomIssue(issue);
    const identity = await resolveIdentity(
      this.dependencies.identityRepository,
      issue.wecom_userid
    );
    const context =
      identity.status === "bound"
        ? await this.dependencies.contextProvider.buildForUser(identity.openclawUserId)
        : {};

    if (createdCase.caseId && identity.status === "bound") {
      await this.caseTraceRecorder.recordContextSnapshot({
        caseId: createdCase.caseId,
        context
      });
    }

    let agentResult = await this.agentRunner.run({
      question: issue.question,
      identity,
      context
    });

    if (
      agentResult.decision === "need_binding" &&
      identity.status === "requires_binding" &&
      this.dependencies.identityBindingService
    ) {
      const bindingRequest = await this.dependencies.identityBindingService.createBindingRequest({
        wecomUserId: issue.wecom_userid,
        wecomChatId: issue.wecom_chatid
      });

      agentResult = {
        ...agentResult,
        userMessage: createBindingUserMessage(bindingRequest.url)
      };
    }

    if (createdCase.caseId) {
      const agentOutput = {
        decision: agentResult.decision,
        ...(agentResult.userMessage ? { userMessage: agentResult.userMessage } : {}),
        ...(agentResult.staffSummary ? { staffSummary: agentResult.staffSummary } : {})
      };

      await this.caseTraceRecorder.recordAgentRun({
        caseId: createdCase.caseId,
        agentName: "mvp_agent_workflow",
        status: "completed",
        input: {
          question: issue.question,
          identity,
          context
        },
        output: agentOutput
      });
      await this.dependencies.caseService.updateCaseStatus(
        createAgentCaseStatusUpdate(createdCase.caseId, agentResult)
      );
    }

    if (agentResult.decision === "escalate") {
      await this.dependencies.staffNotifier.notify({
        caseNo: createdCase.caseNo,
        wecomUserId: issue.wecom_userid,
        question: issue.question,
        summary: agentResult.staffSummary ?? "Agent 无法解决，需要工作人员处理。"
      });
    }

    return {
      ok: true,
      caseNo: createdCase.caseNo,
      message: agentResult.userMessage ?? "问题已记录，处理完成后会在当前对话同步结果。",
      decision: agentResult.decision
    };
  }
}

function createAgentCaseStatusUpdate(
  caseId: string,
  agentResult: AgentWorkflowResult
): CaseStatusUpdate {
  switch (agentResult.decision) {
    case "need_binding":
      return {
        caseId,
        status: "pending_binding",
        category: "agent_needs_binding"
      };
    case "resolved":
      return {
        caseId,
        status: "resolved",
        category: "agent_resolved",
        ...(agentResult.userMessage ? { resolution: agentResult.userMessage } : {})
      };
    case "escalate":
      return {
        caseId,
        status: "pending_staff",
        category: "agent_escalated"
      };
  }
}

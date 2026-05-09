import { describe, expect, it } from "vitest";
import {
  IssueProcessor,
  type AgentRunner,
  type ContextProvider,
  type StaffNotifier,
  type IdentityBindingService
} from "../src/domain/issue-processor.js";
import type { CaseService } from "../src/domain/cases.js";
import type { CaseTraceRecorder } from "../src/domain/case-trace.js";
import type { IdentityRepository } from "../src/domain/identity.js";

describe("IssueProcessor", () => {
  it("creates a case, records Agent context/run, and notifies staff when escalated", async () => {
    const staffNotifications: unknown[] = [];
    const caseStatusUpdates: unknown[] = [];
    const traceRecorder = fakeTraceRecorder();
    const processor = new IssueProcessor({
      caseService: fakeCaseService(caseStatusUpdates),
      identityRepository: fakeIdentityRepository("oc_user_123"),
      contextProvider: fakeContextProvider(),
      caseTraceRecorder: traceRecorder,
      agentRunner: fakeAgentRunner({
        decision: "escalate",
        userMessage: "问题已记录并转交工作人员处理，处理完成后会在当前对话同步结果。",
        staffSummary: "用户请求涉及高风险操作，需要工作人员确认后处理。"
      }),
      staffNotifier: {
        notify: async (message) => {
          staffNotifications.push(message);
        }
      }
    });

    const result = await processor.processUnhandledIssue({
      wecom_userid: "zhangsan",
      wecom_chatid: "chat_1",
      question: "帮我登录服务器重启生产服务",
      reason: "需要执行高风险任务"
    });

    expect(result).toEqual({
      ok: true,
      caseNo: "OC-20260508-0007",
      message: "问题已记录并转交工作人员处理，处理完成后会在当前对话同步结果。",
      decision: "escalate"
    });
    expect(traceRecorder.contextSnapshots).toEqual([
      {
        caseId: "case_uuid_1",
        context: {
          user: { openclawUserId: "oc_user_123" },
          servers: [],
          recentCases: [],
          recentErrors: []
        }
      }
    ]);
    expect(traceRecorder.agentRuns).toEqual([
      {
        caseId: "case_uuid_1",
        agentName: "mvp_agent_workflow",
        status: "completed",
        input: {
          question: "帮我登录服务器重启生产服务",
          identity: {
            status: "bound",
            wecomUserId: "zhangsan",
            openclawUserId: "oc_user_123"
          },
          context: {
            user: { openclawUserId: "oc_user_123" },
            servers: [],
            recentCases: [],
            recentErrors: []
          }
        },
        output: {
          decision: "escalate",
          userMessage: "问题已记录并转交工作人员处理，处理完成后会在当前对话同步结果。",
          staffSummary: "用户请求涉及高风险操作，需要工作人员确认后处理。"
        }
      }
    ]);
    expect(staffNotifications).toEqual([
      {
        caseNo: "OC-20260508-0007",
        wecomUserId: "zhangsan",
        question: "帮我登录服务器重启生产服务",
        summary: "用户请求涉及高风险操作，需要工作人员确认后处理。"
      }
    ]);
    expect(caseStatusUpdates).toEqual([
      {
        caseId: "case_uuid_1",
        status: "pending_staff",
        category: "agent_escalated"
      }
    ]);
  });

  it("marks the case resolved when Agent answers the issue", async () => {
    const caseStatusUpdates: unknown[] = [];
    const processor = new IssueProcessor({
      caseService: fakeCaseService(caseStatusUpdates),
      identityRepository: fakeIdentityRepository("oc_user_123"),
      contextProvider: fakeContextProvider(),
      caseTraceRecorder: fakeTraceRecorder(),
      agentRunner: fakeAgentRunner({
        decision: "resolved",
        userMessage: "请先检查插件目录权限，然后重新启动。"
      }),
      staffNotifier: {
        notify: async () => undefined
      }
    });

    await processor.processUnhandledIssue({
      wecom_userid: "zhangsan",
      question: "插件启动失败"
    });

    expect(caseStatusUpdates).toEqual([
      {
        caseId: "case_uuid_1",
        status: "resolved",
        category: "agent_resolved",
        resolution: "请先检查插件目录权限，然后重新启动。"
      }
    ]);
  });

  it("asks unbound users to bind their OpenClaw account with a binding url", async () => {
    const staffNotifications: unknown[] = [];
    const traceRecorder = fakeTraceRecorder();
    const processor = new IssueProcessor({
      caseService: fakeCaseService(),
      identityRepository: fakeIdentityRepository(null),
      contextProvider: fakeContextProvider(),
      identityBindingService: fakeBindingService(),
      caseTraceRecorder: traceRecorder,
      agentRunner: fakeAgentRunner({
        decision: "need_binding",
        userMessage: "为了继续处理，请先绑定你的 OpenClaw 账号。"
      }),
      staffNotifier: {
        notify: async (message) => {
          staffNotifications.push(message);
        }
      }
    });

    const result = await processor.processUnhandledIssue({
      wecom_userid: "unknown",
      question: "插件启动失败"
    });

    expect(result).toEqual({
      ok: true,
      caseNo: "OC-20260508-0007",
      message: "为了继续处理，请先绑定你的 OpenClaw 账号：https://bind.example.com/wecom?token=bind-token-1",
      decision: "need_binding"
    });
    expect(traceRecorder.contextSnapshots).toEqual([]);
    expect(traceRecorder.agentRuns).toEqual([
      {
        caseId: "case_uuid_1",
        agentName: "mvp_agent_workflow",
        status: "completed",
        input: {
          question: "插件启动失败",
          identity: { status: "requires_binding", wecomUserId: "unknown" },
          context: {}
        },
        output: {
          decision: "need_binding",
          userMessage: "为了继续处理，请先绑定你的 OpenClaw 账号：https://bind.example.com/wecom?token=bind-token-1"
        }
      }
    ]);
    expect(staffNotifications).toEqual([]);
  });
});

function fakeCaseService(statusUpdates: unknown[] = []): CaseService {
  return {
    createFromWecomIssue: async () => ({
      caseId: "case_uuid_1",
      caseNo: "OC-20260508-0007",
      status: "received"
    }),
    updateCaseStatus: async (update) => {
      statusUpdates.push(update);
    }
  };
}

function fakeIdentityRepository(openclawUserId: string | null): IdentityRepository {
  return {
    findActiveBindingByWecomUserId: async (wecomUserId) => {
      if (!openclawUserId) return null;
      return {
        wecomUserId,
        openclawUserId,
        bindStatus: "active"
      };
    }
  };
}

function fakeContextProvider(): ContextProvider {
  return {
    buildForUser: async () => ({
      user: { openclawUserId: "oc_user_123" },
      servers: [],
      recentCases: [],
      recentErrors: []
    })
  };
}

function fakeBindingService(): IdentityBindingService {
  return {
    createBindingRequest: async () => ({
      token: "bind-token-1",
      url: "https://bind.example.com/wecom?token=bind-token-1"
    }),
    confirmBinding: async () => ({
      wecomUserId: "unknown",
      openclawUserId: "oc_user_123"
    })
  };
}

function fakeAgentRunner(result: Awaited<ReturnType<AgentRunner["run"]>>): AgentRunner {
  return {
    run: async () => result
  };
}

function fakeTraceRecorder(): CaseTraceRecorder & {
  contextSnapshots: unknown[];
  agentRuns: unknown[];
} {
  const contextSnapshots: unknown[] = [];
  const agentRuns: unknown[] = [];

  return {
    contextSnapshots,
    agentRuns,
    recordContextSnapshot: async (record) => {
      contextSnapshots.push(record);
    },
    recordAgentRun: async (record) => {
      agentRuns.push(record);
    }
  };
}

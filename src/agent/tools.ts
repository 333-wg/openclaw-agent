import type { JsonObject } from "../types.js";

export type IssueType =
  | "binding"
  | "known_install"
  | "recent_known_error"
  | "high_risk"
  | "unknown";

export interface WorkflowSignals {
  issueType: IssueType;
  matchedErrorMessage?: string;
}

export function analyzeIssue(question: string, context: JsonObject): WorkflowSignals {
  if (/(重启|删除|改配置|root|生产|登录服务器|执行命令)/.test(question)) {
    return { issueType: "high_risk" };
  }

  if (/(安装|怎么装|部署|插件怎么)/.test(question)) {
    return { issueType: "known_install" };
  }

  const recentErrors = Array.isArray(context.recentErrors) ? context.recentErrors : [];
  const matchedError = recentErrors
    .filter(isJsonObject)
    .map((item) => item.message)
    .find((message): message is string => typeof message === "string" && message.length > 0);

  if (matchedError && /(启动失败|加载失败|报错|异常|失败)/.test(question)) {
    return {
      issueType: "recent_known_error",
      matchedErrorMessage: matchedError
    };
  }

  return { issueType: "unknown" };
}

export function createBindingUserMessage(bindingUrl?: string) {
  if (!bindingUrl) {
    return "为了继续处理，请先绑定你的 OpenClaw 账号。";
  }

  return `为了继续处理，请先绑定你的 OpenClaw 账号：${bindingUrl}`;
}

function isJsonObject(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
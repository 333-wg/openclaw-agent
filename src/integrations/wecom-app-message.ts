import type { StaffNotification, StaffNotifier } from "../domain/issue-processor.js";

export interface StaffTextCardInput {
  agentId: number;
  recipients: string[];
  title: string;
  description: string;
  url: string;
  buttonText?: string;
}

export interface StaffTextCardPayload {
  touser: string;
  msgtype: "textcard";
  agentid: number;
  textcard: {
    title: string;
    description: string;
    url: string;
    btntxt: string;
  };
}

export function buildStaffTextCardMessage(input: StaffTextCardInput): StaffTextCardPayload {
  return {
    touser: input.recipients.join("|"),
    msgtype: "textcard",
    agentid: input.agentId,
    textcard: {
      title: input.title,
      description: input.description,
      url: input.url,
      btntxt: input.buttonText ?? "查看工单"
    }
  };
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface WecomAppMessageClientOptions {
  corpId: string;
  appSecret: string;
  fetcher?: FetchLike;
}

export interface WecomApplicationMessageSender {
  sendApplicationMessage(payload: StaffTextCardPayload): Promise<void>;
}

export class WecomAppMessageClient implements WecomApplicationMessageSender {
  private readonly fetcher: FetchLike;

  constructor(private readonly options: WecomAppMessageClientOptions) {
    this.fetcher = options.fetcher ?? defaultFetch;
  }

  async sendApplicationMessage(payload: StaffTextCardPayload): Promise<void> {
    const accessToken = await this.getAccessToken();
    const url = new URL("https://qyapi.weixin.qq.com/cgi-bin/message/send");
    url.searchParams.set("access_token", accessToken);

    const result = await this.requestJson<WecomApiResponse>(url.toString(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    });

    assertWecomSuccess(result, "Failed to send WeCom app message");
  }

  private async getAccessToken(): Promise<string> {
    const url = new URL("https://qyapi.weixin.qq.com/cgi-bin/gettoken");
    url.searchParams.set("corpid", this.options.corpId);
    url.searchParams.set("corpsecret", this.options.appSecret);

    const result = await this.requestJson<WecomAccessTokenResponse>(url.toString());
    assertWecomSuccess(result, "Failed to get WeCom app access token");

    if (!result.access_token) {
      throw new Error("Failed to get WeCom app access token: missing access_token");
    }

    return result.access_token;
  }

  private async requestJson<T>(url: string, init?: RequestInit): Promise<T> {
    const response = await this.fetcher(url, init);

    if (!response.ok) {
      throw new Error(`WeCom API request failed: HTTP ${response.status}`);
    }

    return (await response.json()) as T;
  }
}

export interface WecomStaffNotifierConfig {
  agentId: number;
  recipients: string[];
  adminBaseUrl: string;
}

export function createWecomStaffNotifier(
  config: WecomStaffNotifierConfig,
  sender: WecomApplicationMessageSender
): StaffNotifier {
  return {
    notify: async (notification) => {
      await sender.sendApplicationMessage(
        buildStaffTextCardMessage({
          agentId: config.agentId,
          recipients: config.recipients,
          title: "OpenClaw 新问题待处理",
          description: buildStaffDescription(notification),
          url: buildCaseUrl(config.adminBaseUrl, notification.caseNo)
        })
      );
    }
  };
}

function buildStaffDescription(notification: StaffNotification): string {
  return [
    `工单号：${notification.caseNo}`,
    `用户：${notification.wecomUserId}`,
    `问题：${notification.question}`,
    `分析：${notification.summary}`
  ].join("\n");
}

function buildCaseUrl(adminBaseUrl: string, caseNo: string): string {
  return `${adminBaseUrl.replace(/\/+$/, "")}/cases/${encodeURIComponent(caseNo)}`;
}

function assertWecomSuccess(result: WecomApiResponse, message: string): void {
  if (result.errcode !== 0) {
    throw new Error(`${message}: ${result.errmsg ?? `errcode ${result.errcode}`}`);
  }
}

const defaultFetch: FetchLike = async (url, init) => {
  if (!globalThis.fetch) {
    throw new Error("Global fetch is not available in this Node.js runtime");
  }

  return globalThis.fetch(url, init);
};

interface WecomApiResponse {
  errcode: number;
  errmsg?: string;
}

interface WecomAccessTokenResponse extends WecomApiResponse {
  access_token?: string;
}

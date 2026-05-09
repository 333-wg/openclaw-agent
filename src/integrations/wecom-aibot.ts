import { WSClient } from "@wecom/aibot-node-sdk";

export interface WecomAiBotClient {
  sendMessage(chatId: string, body: unknown): Promise<void>;
}

export interface WecomReplyTarget {
  wecomUserId: string;
  wecomChatId?: string;
}

export interface CaseReplyMessageInput {
  caseNo: string;
  resolution: string;
}

export interface WecomAiBotClientOptions {
  botId: string;
  secret: string;
}

export interface WecomAiBotSdkClientLike {
  connect(): unknown;
  sendMessage(chatId: string, body: unknown): Promise<unknown>;
}

export type WecomAiBotSdkFactory = (
  options: WecomAiBotClientOptions
) => WecomAiBotSdkClientLike;

export function createCaseReplyMessage(input: CaseReplyMessageInput): string {
  return `工单 ${input.caseNo} 已处理完成：${input.resolution}`;
}

export function createWecomAiBotClient(
  options: WecomAiBotClientOptions,
  createSdkClient: WecomAiBotSdkFactory = defaultCreateSdkClient
): WecomAiBotClient {
  const sdkClient = createSdkClient(options);
  sdkClient.connect();

  return {
    sendMessage: async (chatId, body) => {
      await sdkClient.sendMessage(chatId, body);
    }
  };
}

export async function sendCaseReply(
  client: WecomAiBotClient,
  target: WecomReplyTarget,
  message: string
) {
  await client.sendMessage(target.wecomChatId ?? target.wecomUserId, {
    msgtype: "text",
    text: { content: message }
  });
}

function defaultCreateSdkClient(options: WecomAiBotClientOptions): WecomAiBotSdkClientLike {
  return new WSClient(options);
}

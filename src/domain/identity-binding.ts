import { createHmac, timingSafeEqual } from "node:crypto";
import type { JsonObject } from "../types.js";

export interface IdentityBindingRequest {
  wecomUserId: string;
  wecomChatId?: string;
}

export interface IdentityBindingConfirmation {
  token: string;
  openclawUserId: string;
  profile?: JsonObject;
}

export interface IdentityBindingRequestResult {
  token: string;
  url: string;
}

export interface IdentityBindingConfirmationResult {
  wecomUserId: string;
  openclawUserId: string;
}

export interface IdentityBindingService {
  createBindingRequest(input: IdentityBindingRequest): Promise<IdentityBindingRequestResult>;
  confirmBinding(input: IdentityBindingConfirmation): Promise<IdentityBindingConfirmationResult>;
}

export interface IdentityBindingRepository {
  upsertWecomContact(contact: { wecomUserId: string; wecomChatId?: string }): Promise<void>;
  upsertOpenClawUser(record: {
    openclawUserId: string;
    email?: string;
    phone?: string;
    company?: string;
    plan?: string;
    accountStatus?: string;
    profile: JsonObject;
  }): Promise<void>;
  upsertIdentityBinding(record: { wecomUserId: string; openclawUserId: string }): Promise<void>;
}

interface BindingTokenPayload {
  wecomUserId: string;
  wecomChatId?: string;
  issuedAt: string;
}

export interface IdentityBindingServiceOptions {
  bindBaseUrl: string;
  signingSecret: string;
}

export class TokenIdentityBindingService implements IdentityBindingService {
  constructor(
    private readonly repository: IdentityBindingRepository,
    private readonly options: IdentityBindingServiceOptions
  ) {}

  async createBindingRequest(input: IdentityBindingRequest): Promise<IdentityBindingRequestResult> {
    const token = signBindingToken(
      {
        wecomUserId: input.wecomUserId,
        wecomChatId: input.wecomChatId,
        issuedAt: new Date().toISOString()
      },
      this.options.signingSecret
    );

    return {
      token,
      url: createBindingUrl(this.options.bindBaseUrl, token)
    };
  }

  async confirmBinding(input: IdentityBindingConfirmation): Promise<IdentityBindingConfirmationResult> {
    const payload = verifyBindingToken(input.token, this.options.signingSecret);
    const profile = input.profile ?? {};

    await this.repository.upsertWecomContact({
      wecomUserId: payload.wecomUserId,
      wecomChatId: payload.wecomChatId
    });
    await this.repository.upsertOpenClawUser({
      openclawUserId: input.openclawUserId,
      email: readOptionalString(profile.email),
      phone: readOptionalString(profile.phone),
      company: readOptionalString(profile.company),
      plan: readOptionalString(profile.plan),
      accountStatus: readOptionalString(profile.accountStatus),
      profile
    });
    await this.repository.upsertIdentityBinding({
      wecomUserId: payload.wecomUserId,
      openclawUserId: input.openclawUserId
    });

    return {
      wecomUserId: payload.wecomUserId,
      openclawUserId: input.openclawUserId
    };
  }
}

export function createBindingUrl(bindBaseUrl: string, token: string) {
  const url = new URL(bindBaseUrl);
  url.searchParams.set("token", token);
  return url.toString();
}

function signBindingToken(payload: BindingTokenPayload, signingSecret: string) {
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const signature = createHmac("sha256", signingSecret).update(encodedPayload).digest();
  return `${encodedPayload}.${toBase64Url(signature)}`;
}

function verifyBindingToken(token: string, signingSecret: string): BindingTokenPayload {
  const [encodedPayload, encodedSignature] = token.split(".");

  if (!encodedPayload || !encodedSignature) {
    throw new Error("Invalid binding token");
  }

  const expectedSignature = createHmac("sha256", signingSecret).update(encodedPayload).digest();
  const providedSignature = fromBase64Url(encodedSignature);

  if (
    expectedSignature.length !== providedSignature.length ||
    !timingSafeEqual(expectedSignature, providedSignature)
  ) {
    throw new Error("Invalid binding token signature");
  }

  return JSON.parse(fromBase64Url(encodedPayload).toString("utf8")) as BindingTokenPayload;
}

function toBase64Url(value: string | Buffer) {
  return Buffer.from(value)
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function fromBase64Url(value: string) {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const padding = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(`${normalized}${padding}`, "base64");
}

function readOptionalString(value: unknown) {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
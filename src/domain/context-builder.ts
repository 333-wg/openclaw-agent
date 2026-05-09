import type { JsonObject } from "../types.js";

const SECRET_KEY_PATTERN = /(password|secret|token|privatekey|sshkey|apikey)/i;

export interface CaseContextInput {
  user: JsonObject;
  servers?: JsonObject[];
  recentCases?: JsonObject[];
  recentErrors?: JsonObject[];
}

export interface CaseContextSnapshot {
  user: JsonObject;
  servers: JsonObject[];
  recentCases: JsonObject[];
  recentErrors: JsonObject[];
}

export function buildCaseContext(input: CaseContextInput): CaseContextSnapshot {
  return {
    user: sanitizeObject(input.user),
    servers: (input.servers ?? []).map(sanitizeObject),
    recentCases: (input.recentCases ?? []).map(sanitizeObject),
    recentErrors: (input.recentErrors ?? []).map(sanitizeObject)
  };
}

function sanitizeObject(value: JsonObject): JsonObject {
  const sanitized: JsonObject = {};

  for (const [key, child] of Object.entries(value)) {
    if (SECRET_KEY_PATTERN.test(key)) {
      continue;
    }

    sanitized[key] = sanitizeValue(child);
  }

  return sanitized;
}

function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }

  if (value && typeof value === "object") {
    return sanitizeObject(value as JsonObject);
  }

  return value;
}

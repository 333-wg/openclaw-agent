import { describe, expect, it } from "vitest";
import { buildServer } from "../src/server.js";

describe("binding routes", () => {
  it("creates a binding request token and url", async () => {
    const app = buildServer({
      identityBindingService: {
        createBindingRequest: async () => ({
          token: "bind-token-1",
          url: "https://bind.example.com/wecom?token=bind-token-1"
        }),
        confirmBinding: async () => ({
          wecomUserId: "zhangsan",
          openclawUserId: "oc_user_123"
        })
      }
    });

    const response = await app.inject({
      method: "POST",
      url: "/api/internal/bindings/request",
      payload: {
        wecom_userid: "zhangsan",
        wecom_chatid: "chat_1"
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      ok: true,
      binding_token: "bind-token-1",
      binding_url: "https://bind.example.com/wecom?token=bind-token-1"
    });
  });

  it("rejects binding requests without the internal API token when configured", async () => {
    const app = buildServer({
      internalApiToken: "internal-secret",
      identityBindingService: {
        createBindingRequest: async () => {
          throw new Error("should not be called");
        },
        confirmBinding: async () => {
          throw new Error("should not be called");
        }
      }
    });

    const response = await app.inject({
      method: "POST",
      url: "/api/internal/bindings/request",
      payload: {
        wecom_userid: "zhangsan"
      }
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      ok: false,
      error: "unauthorized"
    });
  });

  it("accepts binding requests with the internal API token when configured", async () => {
    const app = buildServer({
      internalApiToken: "internal-secret",
      identityBindingService: {
        createBindingRequest: async () => ({
          token: "bind-token-1",
          url: "https://bind.example.com/wecom?token=bind-token-1"
        }),
        confirmBinding: async () => ({
          wecomUserId: "zhangsan",
          openclawUserId: "oc_user_123"
        })
      }
    });

    const response = await app.inject({
      method: "POST",
      url: "/api/internal/bindings/request",
      headers: {
        authorization: "Bearer internal-secret"
      },
      payload: {
        wecom_userid: "zhangsan"
      }
    });

    expect(response.statusCode).toBe(200);
  });

  it("confirms a binding", async () => {
    const calls: unknown[] = [];
    const app = buildServer({
      identityBindingService: {
        createBindingRequest: async () => ({
          token: "bind-token-1",
          url: "https://bind.example.com/wecom?token=bind-token-1"
        }),
        confirmBinding: async (input) => {
          calls.push(input);
          return {
            wecomUserId: "zhangsan",
            openclawUserId: "oc_user_123"
          };
        }
      }
    });

    const response = await app.inject({
      method: "POST",
      url: "/api/internal/bindings/confirm",
      payload: {
        binding_token: "bind-token-1",
        openclaw_user_id: "oc_user_123",
        email: "user@example.com"
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      ok: true,
      wecom_userid: "zhangsan",
      openclaw_user_id: "oc_user_123"
    });
    expect(calls).toEqual([
      {
        token: "bind-token-1",
        openclawUserId: "oc_user_123",
        profile: {
          email: "user@example.com"
        }
      }
    ]);
  });
});

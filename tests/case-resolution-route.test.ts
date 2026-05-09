import { describe, expect, it } from "vitest";
import { buildServer } from "../src/server.js";
import type { CaseResolver } from "../src/domain/case-resolution.js";

describe("POST /api/internal/cases/:caseNo/resolve", () => {
  it("resolves a case and returns the user reply message", async () => {
    const calls: unknown[] = [];
    const resolver: CaseResolver = {
      resolveCase: async (input) => {
        calls.push(input);
        return {
          ok: true,
          caseNo: input.caseNo,
          message: `工单 ${input.caseNo} 已处理完成：${input.resolution}`
        };
      }
    };
    const app = buildServer({ caseResolver: resolver });

    const response = await app.inject({
      method: "POST",
      url: "/api/internal/cases/OC-20260508-0007/resolve",
      payload: {
        resolution: "插件目录权限已修复，请重新启动 OpenClaw。",
        operator_userid: "staff_a"
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      ok: true,
      case_no: "OC-20260508-0007",
      message: "工单 OC-20260508-0007 已处理完成：插件目录权限已修复，请重新启动 OpenClaw。"
    });
    expect(calls).toEqual([
      {
        caseNo: "OC-20260508-0007",
        resolution: "插件目录权限已修复，请重新启动 OpenClaw。",
        operatorUserId: "staff_a"
      }
    ]);
  });

  it("rejects an empty resolution", async () => {
    const app = buildServer({
      caseResolver: {
        resolveCase: async () => {
          throw new Error("should not be called");
        }
      }
    });

    const response = await app.inject({
      method: "POST",
      url: "/api/internal/cases/OC-20260508-0007/resolve",
      payload: { resolution: "" }
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      ok: false,
      error: "invalid_case_resolution_payload"
    });
  });

  it("rejects case resolution without the internal API token when configured", async () => {
    const app = buildServer({
      internalApiToken: "internal-secret",
      caseResolver: {
        resolveCase: async () => {
          throw new Error("should not be called");
        }
      }
    });

    const response = await app.inject({
      method: "POST",
      url: "/api/internal/cases/OC-20260508-0007/resolve",
      payload: {
        resolution: "已处理"
      }
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      ok: false,
      error: "unauthorized"
    });
  });

  it("accepts case resolution with the internal API token when configured", async () => {
    const app = buildServer({
      internalApiToken: "internal-secret",
      caseResolver: {
        resolveCase: async (input) => ({
          ok: true,
          caseNo: input.caseNo,
          message: "工单已处理完成。"
        })
      }
    });

    const response = await app.inject({
      method: "POST",
      url: "/api/internal/cases/OC-20260508-0007/resolve",
      headers: {
        authorization: "Bearer internal-secret"
      },
      payload: {
        resolution: "已处理"
      }
    });

    expect(response.statusCode).toBe(200);
  });
});

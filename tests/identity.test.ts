import { describe, expect, it } from "vitest";
import { resolveIdentity, type IdentityRepository } from "../src/domain/identity.js";

describe("resolveIdentity", () => {
  it("resolves an active Enterprise WeChat user binding", async () => {
    const repo: IdentityRepository = {
      findActiveBindingByWecomUserId: async () => ({
        wecomUserId: "zhangsan",
        openclawUserId: "oc_user_123",
        bindStatus: "active"
      })
    };

    await expect(resolveIdentity(repo, "zhangsan")).resolves.toEqual({
      status: "bound",
      wecomUserId: "zhangsan",
      openclawUserId: "oc_user_123"
    });
  });

  it("requires binding when no active mapping exists", async () => {
    const repo: IdentityRepository = {
      findActiveBindingByWecomUserId: async () => null
    };

    await expect(resolveIdentity(repo, "unknown")).resolves.toEqual({
      status: "requires_binding",
      wecomUserId: "unknown"
    });
  });
});

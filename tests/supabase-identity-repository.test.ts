import { describe, expect, it } from "vitest";
import {
  SupabaseIdentityRepository,
  type SupabaseIdentityClientLike
} from "../src/integrations/supabase-identity-repository.js";

describe("SupabaseIdentityRepository", () => {
  it("loads an active binding by Enterprise WeChat user id", async () => {
    const client: SupabaseIdentityClientLike = {
      from: (table) => ({
        select: (columns) =>
          fakeIdentityQuery({
            wecom_userid: "zhangsan",
            openclaw_user_id: "oc_user_123",
            bind_status: "active"
          })
      })
    };
    const repository = new SupabaseIdentityRepository(client);

    await expect(repository.findActiveBindingByWecomUserId("zhangsan")).resolves.toEqual({
      wecomUserId: "zhangsan",
      openclawUserId: "oc_user_123",
      bindStatus: "active"
    });
  });

  it("returns null when no binding exists", async () => {
    const client: SupabaseIdentityClientLike = {
      from: () => ({
        select: () => fakeIdentityQuery(null)
      })
    };
    const repository = new SupabaseIdentityRepository(client);

    await expect(repository.findActiveBindingByWecomUserId("unknown")).resolves.toBeNull();
  });
});

function fakeIdentityQuery<T>(data: T) {
  const query = {
    eq: () => query,
    maybeSingle: async () => ({
      data,
      error: null
    })
  };
  return query;
}

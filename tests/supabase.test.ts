import { describe, expect, it } from "vitest";
import { createSupabaseClient } from "../src/integrations/supabase.js";

describe("createSupabaseClient", () => {
  it("creates a Supabase client", () => {
    const client = createSupabaseClient({
      supabaseUrl: "https://example.supabase.co",
      supabaseServiceRoleKey: "service-role"
    });

    expect(client).toBeDefined();
  });
});

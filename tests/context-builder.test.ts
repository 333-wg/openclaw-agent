import { describe, expect, it } from "vitest";
import { buildCaseContext } from "../src/domain/context-builder.js";

describe("buildCaseContext", () => {
  it("keeps useful user context while removing secrets", () => {
    const context = buildCaseContext({
      user: {
        openclawUserId: "oc_user_123",
        plan: "pro",
        accountStatus: "active",
        password: "never-show-this"
      },
      servers: [
        {
          serverName: "prod-01",
          ip: "10.0.0.8",
          port: 22,
          os: "Ubuntu",
          status: "online",
          credentialRef: "vault://server/prod-01",
          sshKey: "PRIVATE KEY"
        }
      ],
      recentCases: [{ caseNo: "OC-1", title: "插件启动失败" }],
      recentErrors: [{ message: "plugin load failed", token: "secret-token" }]
    });

    expect(context.user).toEqual({
      openclawUserId: "oc_user_123",
      plan: "pro",
      accountStatus: "active"
    });
    expect(context.servers).toEqual([
      {
        serverName: "prod-01",
        ip: "10.0.0.8",
        port: 22,
        os: "Ubuntu",
        status: "online",
        credentialRef: "vault://server/prod-01"
      }
    ]);
    expect(JSON.stringify(context)).not.toContain("never-show-this");
    expect(JSON.stringify(context)).not.toContain("PRIVATE KEY");
    expect(JSON.stringify(context)).not.toContain("secret-token");
  });
});

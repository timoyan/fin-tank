/** @vitest-environment node */
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  disposeWorkersTestPlatform,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../test/harness";
import { recordAuthzAuditEvent, shouldAuditAuthzDecision } from "./audit";

describe("authz/audit", () => {
  it("shouldAuditAuthzDecision logs all denials and oauth_grant writes, skips allowed reads", () => {
    expect(
      shouldAuditAuthzDecision({ kind: "oauth_grant" }, "personal.read", {
        allow: true,
      }),
    ).toBe(false);
    expect(
      shouldAuditAuthzDecision({ kind: "user_session" }, "personal.read", {
        allow: true,
      }),
    ).toBe(false);
    expect(
      shouldAuditAuthzDecision({ kind: "oauth_grant" }, "personal.tx.write", {
        allow: true,
      }),
    ).toBe(true);
    expect(
      shouldAuditAuthzDecision(
        { kind: "oauth_grant" },
        "ledger.expense.write",
        {
          allow: true,
        },
      ),
    ).toBe(true);
    expect(
      shouldAuditAuthzDecision({ kind: "oauth_grant" }, "personal.read", {
        allow: false,
        reason: "resource_constrained",
      }),
    ).toBe(true);
    expect(
      shouldAuditAuthzDecision(
        { kind: "user_session" },
        "shared.invite.manage",
        {
          allow: false,
          reason: "forbidden_role",
        },
      ),
    ).toBe(true);
  });

  describe("recordAuthzAuditEvent (D1)", () => {
    let env: WorkersTestEnv;

    beforeAll(async () => {
      env = await startWorkersTestPlatform();
    });

    afterAll(async () => {
      await disposeWorkersTestPlatform();
    });

    beforeEach(async () => {
      await resetWorkersTestDb(env);
    });

    it("persists audit rows for writes and denials", async () => {
      await recordAuthzAuditEvent(env.DB, {
        userId: "u_1",
        principalKind: "oauth_grant",
        grantId: "g_1",
        capability: "personal.tx.write",
        resourceType: "personal",
        resourceId: "tx_1",
        decision: "allow",
        now: 1000,
      });
      await recordAuthzAuditEvent(env.DB, {
        userId: "u_1",
        principalKind: "oauth_grant",
        grantId: "g_1",
        capability: "ledger.read",
        resourceType: "ledger",
        resourceId: "l_1",
        decision: "deny",
        reason: "external_agent_disabled",
        now: 2000,
      });

      const res = await env.DB.prepare(
        "SELECT user_id, principal_kind, grant_id, capability, resource_type, resource_id, decision, reason, created_at FROM authz_audit_events ORDER BY created_at ASC",
      ).all();
      expect(res.results).toEqual([
        {
          user_id: "u_1",
          principal_kind: "oauth_grant",
          grant_id: "g_1",
          capability: "personal.tx.write",
          resource_type: "personal",
          resource_id: "tx_1",
          decision: "allow",
          reason: null,
          created_at: 1000,
        },
        {
          user_id: "u_1",
          principal_kind: "oauth_grant",
          grant_id: "g_1",
          capability: "ledger.read",
          resource_type: "ledger",
          resource_id: "l_1",
          decision: "deny",
          reason: "external_agent_disabled",
          created_at: 2000,
        },
      ]);
    });

    it("fails safely without throwing on D1 error", async () => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
      const brokenDb = {
        prepare: () => {
          throw new Error("db down");
        },
      } as unknown as D1Database;

      await expect(
        recordAuthzAuditEvent(brokenDb, {
          userId: "u_1",
          principalKind: "oauth_grant",
          grantId: "g_1",
          capability: "personal.tx.write",
          resourceType: "personal",
          decision: "deny",
          reason: "resource_constrained",
        }),
      ).resolves.toBeUndefined();
      expect(warnSpy).toHaveBeenCalled();
      warnSpy.mockRestore();
    });
  });
});

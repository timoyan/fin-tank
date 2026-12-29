/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { OAuthGrantPrincipal } from "#fn/authz";
import { SCOPE_FINANCE_LEDGERS_READ } from "#fn/oauth/scopes";
import {
  disposeWorkersTestPlatform,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../test/harness";
import { LEDGER_NOT_FOUND_MESSAGE, resolveLedgerAccess } from "./ledgerAccess";

const NOW = 1_700_000_000_000;

async function user(db: D1Database, id: string) {
  await db
    .prepare(
      `INSERT INTO users (id, email, nickname, email_verified, created_at)
       VALUES (?, ?, ?, 1, ?)`,
    )
    .bind(id, `${id}@t.example`, id, NOW)
    .run();
}

async function ledger(
  db: D1Database,
  opts: { id?: string; owner?: string; deleted?: number; status?: string } = {},
) {
  const id = opts.id ?? "L1";
  const owner = opts.owner ?? "owner";
  await db
    .prepare(
      `INSERT INTO ledgers (
        user_id, id, name, start_date, end_date, note, status,
        sharing_paused, sharing_paused_at, updated_at, is_deleted
      ) VALUES (?, ?, '旅遊', '2026-01-01', NULL, NULL, ?, 0, NULL, ?, ?)`,
    )
    .bind(owner, id, opts.status ?? "open", NOW, opts.deleted ?? 0)
    .run();
}

async function memberCount(db: D1Database, ledgerId = "L1") {
  const row = await db
    .prepare("SELECT COUNT(*) AS c FROM ledger_members WHERE ledger_id = ?")
    .bind(ledgerId)
    .first<{ c: number }>();
  return Number(row?.c ?? 0);
}

describe("resolveLedgerAccess", () => {
  let env: WorkersTestEnv;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  });

  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
    await user(env.DB, "owner");
    await user(env.DB, "editor");
    await user(env.DB, "outsider");
  });

  it("returns the member role and does not insert a row", async () => {
    await ledger(env.DB);
    await env.DB.prepare(
      `INSERT INTO ledger_members (ledger_id, user_id, role, updated_at)
       VALUES ('L1', 'editor', 'editor', ?)`,
    )
      .bind(NOW)
      .run();
    const before = await memberCount(env.DB);

    const result = await resolveLedgerAccess(env.DB, "L1", "editor");

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.role).toBe("editor");
    expect(await memberCount(env.DB)).toBe(before);
  });

  it("treats a legacy owner without a member row as owner and does not insert", async () => {
    await ledger(env.DB);
    const before = await memberCount(env.DB);

    const result = await resolveLedgerAccess(env.DB, "L1", "owner");

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.role).toBe("owner");
    expect(await memberCount(env.DB)).toBe(before);
    expect(before).toBe(0);
  });

  it("uses one not-found result for missing, deleted, and non-member", async () => {
    await ledger(env.DB, { deleted: 1 });
    await ledger(env.DB, { id: "L2" });
    const before = await memberCount(env.DB, "L2");

    const missing = await resolveLedgerAccess(env.DB, "nope", "owner");
    const deleted = await resolveLedgerAccess(env.DB, "L1", "owner");
    const stranger = await resolveLedgerAccess(env.DB, "L2", "outsider");

    for (const result of [missing, deleted, stranger]) {
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe("not_found");
        expect(result.message).toBe(LEDGER_NOT_FOUND_MESSAGE);
      }
    }
    expect(missing.ok === deleted.ok && deleted.ok === stranger.ok).toBe(true);
    if (!missing.ok && !deleted.ok && !stranger.ok) {
      expect(missing.message).toBe(deleted.message);
      expect(deleted.message).toBe(stranger.message);
    }
    expect(await memberCount(env.DB, "L2")).toBe(before);
  });

  it("enforces resourceConstraints when passed an OAuthGrantPrincipal", async () => {
    await ledger(env.DB, { id: "L1" });
    await ledger(env.DB, { id: "L2" });
    await env.DB.prepare(
      `INSERT INTO ledger_members (ledger_id, user_id, role, updated_at)
       VALUES ('L1', 'editor', 'editor', ?),
              ('L2', 'editor', 'editor', ?)`,
    )
      .bind(NOW, NOW)
      .run();

    const grant: OAuthGrantPrincipal = {
      kind: "oauth_grant",
      userId: "editor",
      clientId: "c1",
      grantId: "g1",
      scopes: [SCOPE_FINANCE_LEDGERS_READ],
      resource: null,
      resourceConstraints: { ledgerIds: ["L1"] },
    };

    const allowed = await resolveLedgerAccess(env.DB, "L1", grant);
    expect(allowed.ok).toBe(true);

    const denied = await resolveLedgerAccess(env.DB, "L2", grant);
    expect(denied.ok).toBe(false);
    if (!denied.ok) {
      expect(denied.code).toBe("not_found");
      expect(denied.message).toBe(LEDGER_NOT_FOUND_MESSAGE);
    }

    const audit = await env.DB.prepare(
      "SELECT decision, reason, resource_id FROM authz_audit_events WHERE grant_id = 'g1' ORDER BY created_at DESC LIMIT 1",
    ).first<{ decision: string; reason: string; resource_id: string }>();
    expect(audit).toEqual({
      decision: "deny",
      reason: "resource_constrained",
      resource_id: "L2",
    });
  });

  it("blocks external oauth_grant when allow_mcp_access = 0 while allowing string/human access", async () => {
    await ledger(env.DB, { id: "L_NO_MCP" });
    await env.DB.prepare(
      "UPDATE ledgers SET allow_mcp_access = 0 WHERE id = 'L_NO_MCP'",
    ).run();

    const grant: OAuthGrantPrincipal = {
      kind: "oauth_grant",
      userId: "owner",
      clientId: "c1",
      grantId: "g_mcp_off",
      scopes: [SCOPE_FINANCE_LEDGERS_READ],
      resource: null,
    };

    const mcpRes = await resolveLedgerAccess(env.DB, "L_NO_MCP", grant);
    expect(mcpRes.ok).toBe(false);
    if (!mcpRes.ok) {
      expect(mcpRes.code).toBe("forbidden");
    }

    const humanRes = await resolveLedgerAccess(env.DB, "L_NO_MCP", "owner");
    expect(humanRes.ok).toBe(true);

    const audit = await env.DB.prepare(
      "SELECT decision, reason, resource_id FROM authz_audit_events WHERE grant_id = 'g_mcp_off' LIMIT 1",
    ).first<{ decision: string; reason: string; resource_id: string }>();
    expect(audit).toEqual({
      decision: "deny",
      reason: "external_agent_disabled",
      resource_id: "L_NO_MCP",
    });
  });
});

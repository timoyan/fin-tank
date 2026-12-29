/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { issueSession, SESSION_COOKIE } from "#fn/authn";
import {
  disposeWorkersTestPlatform,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../test/harness";
import { onRequestPatch as patchLedgerMcpAccess } from "./ledgers/[ledgerId]/mcp-access";
import { onRequestPatch as patchPortfolioMcpAccess } from "./portfolio-books/[bookId]/mcp-access";

const NOW = 1_700_000_000_000;

async function createUserWithCookie(db: D1Database, id: string) {
  await db
    .prepare(
      "INSERT INTO users (id, email, nickname, email_verified, created_at) VALUES (?, ?, ?, 1, ?)",
    )
    .bind(id, `${id}@t.example`, id, NOW)
    .run();
  const issued = await issueSession(
    db,
    id,
    new Request("https://app.example/"),
  );
  if (!issued.ok) throw new Error(`Failed to issue session for ${id}`);
  return `${SESSION_COOKIE}=${issued.token}`;
}

describe("PATCH mcp-access endpoints (Owner-only)", () => {
  let env: WorkersTestEnv;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  });

  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
    await env.DB.prepare("DELETE FROM authz_audit_events").run();
  });

  it("allows ledger Owner to toggle allow_mcp_access, rejects Editor with 403, rejects outsider with 404, and audits denials", async () => {
    const ownerCookie = await createUserWithCookie(env.DB, "owner");
    const editorCookie = await createUserWithCookie(env.DB, "editor");
    const outsiderCookie = await createUserWithCookie(env.DB, "outsider");

    await env.DB.prepare(
      `INSERT INTO ledgers (user_id, id, name, start_date, status, sharing_paused, allow_mcp_access, updated_at, is_deleted)
       VALUES ('owner', 'L1', '東京', '2026-01-01', 'open', 0, 1, ?, 0)`,
    )
      .bind(NOW)
      .run();
    await env.DB.prepare(
      `INSERT INTO ledger_members (ledger_id, user_id, role, updated_at)
       VALUES ('L1', 'owner', 'owner', ?), ('L1', 'editor', 'editor', ?)`,
    )
      .bind(NOW, NOW)
      .run();

    const outsiderRes = await patchLedgerMcpAccess({
      request: new Request("https://app.example/api/ledgers/L1/mcp-access", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: outsiderCookie,
        },
        body: JSON.stringify({ allow_mcp_access: false }),
      }),
      env: { DB: env.DB },
      params: { ledgerId: "L1" },
    } as unknown as Parameters<typeof patchLedgerMcpAccess>[0]);
    expect(outsiderRes.status).toBe(404);

    const editorRes = await patchLedgerMcpAccess({
      request: new Request("https://app.example/api/ledgers/L1/mcp-access", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: editorCookie,
        },
        body: JSON.stringify({ allow_mcp_access: false }),
      }),
      env: { DB: env.DB },
      params: { ledgerId: "L1" },
    } as unknown as Parameters<typeof patchLedgerMcpAccess>[0]);
    expect(editorRes.status).toBe(403);

    const audits = await env.DB.prepare(
      "SELECT user_id, decision, reason, resource_type, resource_id FROM authz_audit_events ORDER BY created_at ASC",
    ).all<{
      user_id: string;
      decision: string;
      reason: string;
      resource_type: string;
      resource_id: string;
    }>();
    expect(audits.results).toEqual([
      {
        user_id: "outsider",
        decision: "deny",
        reason: "not_member",
        resource_type: "ledger",
        resource_id: "L1",
      },
      {
        user_id: "editor",
        decision: "deny",
        reason: "forbidden_role",
        resource_type: "ledger",
        resource_id: "L1",
      },
    ]);

    const ownerRes = await patchLedgerMcpAccess({
      request: new Request("https://app.example/api/ledgers/L1/mcp-access", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: ownerCookie,
        },
        body: JSON.stringify({ allow_mcp_access: false }),
      }),
      env: { DB: env.DB },
      params: { ledgerId: "L1" },
    } as unknown as Parameters<typeof patchLedgerMcpAccess>[0]);
    expect(ownerRes.status).toBe(200);
    expect(await ownerRes.json()).toMatchObject({
      id: "L1",
      allow_mcp_access: 0,
    });

    const row = await env.DB.prepare(
      "SELECT allow_mcp_access FROM ledgers WHERE id = 'L1'",
    ).first<{ allow_mcp_access: number }>();
    expect(row?.allow_mcp_access).toBe(0);
  });

  it("allows portfolio book Owner to toggle allow_mcp_access, rejects Viewer with 403, rejects outsider with 404, and audits denials", async () => {
    const ownerCookie = await createUserWithCookie(env.DB, "owner");
    const viewerCookie = await createUserWithCookie(env.DB, "viewer");
    const outsiderCookie = await createUserWithCookie(env.DB, "outsider");

    await env.DB.prepare(
      `INSERT INTO portfolio_books (user_id, id, name, currency, status, sharing_paused, allow_mcp_access, updated_at, is_deleted)
       VALUES ('owner', 'B1', '共編投資簿', 'TWD', 'open', 0, 1, ?, 0)`,
    )
      .bind(NOW)
      .run();
    await env.DB.prepare(
      `INSERT INTO portfolio_members (book_id, user_id, role, updated_at)
       VALUES ('B1', 'owner', 'owner', ?), ('B1', 'viewer', 'viewer', ?)`,
    )
      .bind(NOW, NOW)
      .run();

    const outsiderRes = await patchPortfolioMcpAccess({
      request: new Request(
        "https://app.example/api/portfolio-books/B1/mcp-access",
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: outsiderCookie,
          },
          body: JSON.stringify({ allow_mcp_access: false }),
        },
      ),
      env: { DB: env.DB },
      params: { bookId: "B1" },
    } as unknown as Parameters<typeof patchPortfolioMcpAccess>[0]);
    expect(outsiderRes.status).toBe(404);

    const viewerRes = await patchPortfolioMcpAccess({
      request: new Request(
        "https://app.example/api/portfolio-books/B1/mcp-access",
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: viewerCookie,
          },
          body: JSON.stringify({ allow_mcp_access: false }),
        },
      ),
      env: { DB: env.DB },
      params: { bookId: "B1" },
    } as unknown as Parameters<typeof patchPortfolioMcpAccess>[0]);
    expect(viewerRes.status).toBe(403);

    const audits = await env.DB.prepare(
      "SELECT user_id, decision, reason, resource_type, resource_id FROM authz_audit_events ORDER BY created_at ASC",
    ).all<{
      user_id: string;
      decision: string;
      reason: string;
      resource_type: string;
      resource_id: string;
    }>();
    expect(audits.results).toEqual([
      {
        user_id: "outsider",
        decision: "deny",
        reason: "not_member",
        resource_type: "portfolio_book",
        resource_id: "B1",
      },
      {
        user_id: "viewer",
        decision: "deny",
        reason: "forbidden_role",
        resource_type: "portfolio_book",
        resource_id: "B1",
      },
    ]);

    const ownerRes = await patchPortfolioMcpAccess({
      request: new Request(
        "https://app.example/api/portfolio-books/B1/mcp-access",
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: ownerCookie,
          },
          body: JSON.stringify({ allow_mcp_access: false }),
        },
      ),
      env: { DB: env.DB },
      params: { bookId: "B1" },
    } as unknown as Parameters<typeof patchPortfolioMcpAccess>[0]);
    expect(ownerRes.status).toBe(200);
    expect(await ownerRes.json()).toMatchObject({
      id: "B1",
      allow_mcp_access: 0,
    });
  });
});

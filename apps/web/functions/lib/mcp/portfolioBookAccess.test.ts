/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { OAuthGrantPrincipal } from "#fn/authz";
import { SCOPE_FINANCE_PORTFOLIO_BOOKS_READ } from "#fn/oauth/scopes";
import {
  disposeWorkersTestPlatform,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../test/harness";
import {
  PORTFOLIO_BOOK_NOT_FOUND_MESSAGE,
  resolvePortfolioBookAccess,
} from "./portfolioBookAccess";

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

async function book(
  db: D1Database,
  opts: {
    id?: string;
    owner?: string;
    deleted?: number;
    allowMcp?: number;
  } = {},
) {
  const id = opts.id ?? "B1";
  const owner = opts.owner ?? "owner";
  await db
    .prepare(
      `INSERT INTO portfolio_books (user_id, id, name, currency, status, sharing_paused, allow_mcp_access, updated_at, is_deleted)
       VALUES (?, ?, '家庭簿', 'TWD', 'open', 0, ?, ?, ?)`,
    )
    .bind(owner, id, opts.allowMcp ?? 1, NOW, opts.deleted ?? 0)
    .run();
}

describe("resolvePortfolioBookAccess", () => {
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

  it("returns member role and legacy owner without inserting member row", async () => {
    await book(env.DB);
    await env.DB.prepare(
      `INSERT INTO portfolio_members (book_id, user_id, role, updated_at)
       VALUES ('B1', 'editor', 'editor', ?)`,
    )
      .bind(NOW)
      .run();
    const memberRes = await resolvePortfolioBookAccess(env.DB, "B1", "editor");
    expect(memberRes.ok).toBe(true);
    if (memberRes.ok) expect(memberRes.data.role).toBe("editor");

    const ownerRes = await resolvePortfolioBookAccess(env.DB, "B1", "owner");
    expect(ownerRes.ok).toBe(true);
    if (ownerRes.ok) expect(ownerRes.data.role).toBe("owner");
  });

  it("uses one not-found for missing, deleted, and non-member", async () => {
    await book(env.DB, { deleted: 1 });
    await book(env.DB, { id: "B2" });
    for (const id of ["nope", "B1", "B2"]) {
      const userId = id === "B2" ? "outsider" : "owner";
      const result = await resolvePortfolioBookAccess(env.DB, id, userId);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe("not_found");
        expect(result.message).toBe(PORTFOLIO_BOOK_NOT_FOUND_MESSAGE);
      }
    }
  });

  it("enforces portfolioBookIds for oauth_grant", async () => {
    await book(env.DB, { id: "B1" });
    await book(env.DB, { id: "B2" });
    await env.DB.prepare(
      `INSERT INTO portfolio_members (book_id, user_id, role, updated_at)
       VALUES ('B1', 'editor', 'editor', ?), ('B2', 'editor', 'editor', ?)`,
    )
      .bind(NOW, NOW)
      .run();

    const grant: OAuthGrantPrincipal = {
      kind: "oauth_grant",
      userId: "editor",
      clientId: "c1",
      grantId: "g1",
      scopes: [SCOPE_FINANCE_PORTFOLIO_BOOKS_READ],
      resource: null,
      resourceConstraints: { portfolioBookIds: ["B1"] },
    };

    expect((await resolvePortfolioBookAccess(env.DB, "B1", grant)).ok).toBe(
      true,
    );
    const denied = await resolvePortfolioBookAccess(env.DB, "B2", grant);
    expect(denied.ok).toBe(false);
    if (!denied.ok) {
      expect(denied.message).toBe(PORTFOLIO_BOOK_NOT_FOUND_MESSAGE);
    }
    const audit = await env.DB.prepare(
      "SELECT decision, reason, resource_id FROM authz_audit_events WHERE grant_id = 'g1' ORDER BY created_at DESC LIMIT 1",
    ).first<{ decision: string; reason: string; resource_id: string }>();
    expect(audit?.reason).toBe("resource_constrained");
    expect(audit?.resource_id).toBe("B2");
  });

  it("blocks oauth_grant when allow_mcp_access = 0", async () => {
    await book(env.DB, { id: "B_OFF", allowMcp: 0 });
    const grant: OAuthGrantPrincipal = {
      kind: "oauth_grant",
      userId: "owner",
      clientId: "c1",
      grantId: "g_off",
      scopes: [SCOPE_FINANCE_PORTFOLIO_BOOKS_READ],
      resource: null,
    };
    const mcpRes = await resolvePortfolioBookAccess(env.DB, "B_OFF", grant);
    expect(mcpRes.ok).toBe(false);
    if (!mcpRes.ok) {
      expect(mcpRes.code).toBe("forbidden");
      expect(mcpRes.message).toBe("此共享投資簿未開放外部 Agent 存取");
    }
    expect(
      (await resolvePortfolioBookAccess(env.DB, "B_OFF", "owner")).ok,
    ).toBe(true);
  });
});

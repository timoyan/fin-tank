/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { pkceChallengeS256 } from "#fn/oauth/pkce";
import {
  callOnRequest,
  cookieFromSetCookie,
  disposeWorkersTestPlatform,
  jsonRequest,
  readJson,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../test/harness";
import { onRequestPost as register } from "../auth/register";
import { onRequestGet as auditEventsGet } from "./audit-events";
import { onRequestPost as oauthConsent } from "./consent";
import { onRequestPost as oauthRegister } from "./register";
import { onRequestPost as oauthToken } from "./token";

type AuditEventResponse = {
  events: Array<{
    id: string;
    principal_kind: string;
    grant_id: string | null;
    client_name: string | null;
    grant_revoked: boolean | null;
    capability: string;
    resource_type: string;
    resource_id: string | null;
    resource_label: string | null;
    decision: "allow" | "deny";
    reason: string | null;
    created_at: number;
  }>;
};

async function registerUser(
  env: WorkersTestEnv,
  email: string,
  nickname: string,
): Promise<{ userId: string; cookie: string }> {
  const res = await callOnRequest(
    register,
    jsonRequest("http://localhost/api/auth/register", "POST", {
      email,
      password: "password123",
      nickname,
    }),
    env,
  );
  expect(res.status).toBe(200);
  const body = await readJson<{ user: { id: string } }>(res);
  const cookie = cookieFromSetCookie(res.headers.get("Set-Cookie"));
  if (!cookie) {
    throw new Error("Expected fin_tank_session Set-Cookie header");
  }
  return { userId: body.user.id, cookie };
}

async function createGrantAndToken(
  env: WorkersTestEnv,
  cookie: string,
  clientName: string,
): Promise<{ grantId: string; accessToken: string }> {
  const redirectUri = "http://127.0.0.1:9999/callback";
  const dcr = await callOnRequest(
    oauthRegister,
    jsonRequest("http://localhost/api/oauth/register", "POST", {
      client_name: clientName,
      redirect_uris: [redirectUri],
      token_endpoint_auth_method: "none",
    }),
    env,
  );
  const { client_id } = await readJson<{ client_id: string }>(dcr);

  const codeVerifier = "b".repeat(64);
  const codeChallenge = await pkceChallengeS256(codeVerifier);
  const consentRes = await callOnRequest(
    oauthConsent,
    jsonRequest(
      "http://localhost/api/oauth/consent",
      "POST",
      {
        client_id,
        redirect_uri: redirectUri,
        scope: "finance:read",
        state: "st1",
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
        resource: "http://localhost/api/mcp",
        approve: true,
      },
      cookie,
    ),
    env,
  );
  const consentBody = await readJson<{
    redirect_to: string;
    grant_id: string;
  }>(consentRes);
  const code = new URL(consentBody.redirect_to).searchParams.get("code") ?? "";

  const tokenRes = await callOnRequest(
    oauthToken,
    new Request("http://localhost/api/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id,
        code_verifier: codeVerifier,
      }).toString(),
    }),
    env,
  );
  const tokenBody = await readJson<{ access_token: string }>(tokenRes);
  return {
    grantId: consentBody.grant_id,
    accessToken: tokenBody.access_token,
  };
}

describe("GET /api/oauth/audit-events", () => {
  let env: WorkersTestEnv;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  }, 60_000);

  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
  });

  it("rejects unauthenticated and MCP Bearer token requests with 401", async () => {
    const alice = await registerUser(env, "alice@example.com", "Alice");
    const { accessToken } = await createGrantAndToken(
      env,
      alice.cookie,
      "Alice Agent",
    );

    const unauth = await callOnRequest(
      auditEventsGet,
      new Request("http://localhost/api/oauth/audit-events"),
      env,
    );
    expect(unauth.status).toBe(401);

    const bearer = await callOnRequest(
      auditEventsGet,
      new Request("http://localhost/api/oauth/audit-events", {
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      env,
    );
    expect(bearer.status).toBe(401);
  });

  it("validates decision query param and returns 400 on invalid values", async () => {
    const alice = await registerUser(env, "alice@example.com", "Alice");
    const res = await callOnRequest(
      auditEventsGet,
      new Request("http://localhost/api/oauth/audit-events?decision=invalid", {
        headers: { Cookie: alice.cookie },
      }),
      env,
    );
    expect(res.status).toBe(400);
    const body = await readJson<{ error: string }>(res);
    expect(body.error).toBe("Invalid decision filter");
  });

  it("isolates by user_id, enriches revoked grant and verified resource labels, and filters properly", async () => {
    const alice = await registerUser(env, "alice@example.com", "Alice");
    const bob = await registerUser(env, "bob@example.com", "Bob");

    const aliceGrant = await createGrantAndToken(
      env,
      alice.cookie,
      "Gemini Connector",
    );
    const bobGrant = await createGrantAndToken(env, bob.cookie, "Bob Agent");

    const now = Date.now();
    // Mark Alice's grant as revoked.
    await env.DB.prepare("UPDATE oauth_grants SET revoked_at = ? WHERE id = ?")
      .bind(now, aliceGrant.grantId)
      .run();

    // Seed resources for enrichment tests.
    await env.DB.prepare(
      `INSERT INTO funding_locations (id, user_id, name, kind, currency, is_deleted, updated_at)
       VALUES (?, ?, ?, 'cash', 'TWD', 0, ?)`,
    )
      .bind("fund_alice", alice.userId, "現金錢包", now)
      .run();
    await env.DB.prepare(
      `INSERT INTO funding_locations (id, user_id, name, kind, currency, is_deleted, updated_at)
       VALUES (?, ?, ?, 'cash', 'TWD', 0, ?)`,
    )
      .bind("fund_bob", bob.userId, "Bob Wallet", now)
      .run();
    await env.DB.prepare(
      `INSERT INTO ledgers (user_id, id, name, start_date, status, sharing_paused, allow_mcp_access, updated_at, is_deleted)
       VALUES (?, ?, ?, '2026-01-01', 'open', 0, 1, ?, 0)`,
    )
      .bind(alice.userId, "led_alice", "家庭帳本", now)
      .run();
    await env.DB.prepare(
      `INSERT INTO ledger_members (ledger_id, user_id, role, updated_at)
       VALUES (?, ?, 'owner', ?)`,
    )
      .bind("led_alice", alice.userId, now)
      .run();
    await env.DB.prepare(
      `INSERT INTO ledgers (user_id, id, name, start_date, status, sharing_paused, allow_mcp_access, updated_at, is_deleted)
       VALUES (?, ?, ?, '2026-01-01', 'open', 0, 1, ?, 0)`,
    )
      .bind(bob.userId, "led_foreign", "Bob Private Ledger", now)
      .run();
    await env.DB.prepare(
      `INSERT INTO portfolio_books (user_id, id, name, currency, status, sharing_paused, allow_mcp_access, updated_at, is_deleted)
       VALUES (?, ?, ?, 'TWD', 'open', 0, 1, ?, 0)`,
    )
      .bind(alice.userId, "book_alice", "存股投資簿", now)
      .run();
    await env.DB.prepare(
      `INSERT INTO portfolio_members (book_id, user_id, role, updated_at)
       VALUES (?, ?, 'owner', ?)`,
    )
      .bind("book_alice", alice.userId, now)
      .run();

    // Seed audit events.
    const insertEvent = async (
      id: string,
      userId: string,
      grantId: string | null,
      capability: string,
      resourceType: string,
      resourceId: string | null,
      decision: "allow" | "deny",
      reason: string | null,
      createdAt: number,
    ) => {
      await env.DB.prepare(
        `INSERT INTO authz_audit_events (
          id, user_id, principal_kind, grant_id, capability,
          resource_type, resource_id, decision, reason, created_at
        ) VALUES (?, ?, 'oauth_grant', ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          id,
          userId,
          grantId,
          capability,
          resourceType,
          resourceId,
          decision,
          reason,
          createdAt,
        )
        .run();
    };

    await insertEvent(
      "aza_1",
      alice.userId,
      aliceGrant.grantId,
      "personal.tx.write",
      "personal",
      "fund_alice",
      "allow",
      null,
      now - 1000,
    );
    await insertEvent(
      "aza_2",
      alice.userId,
      aliceGrant.grantId,
      "ledger.expense.write",
      "ledger",
      "led_alice",
      "deny",
      "resource_constrained",
      now - 2000,
    );
    await insertEvent(
      "aza_3",
      alice.userId,
      aliceGrant.grantId,
      "ledger.expense.write",
      "ledger",
      "led_foreign",
      "deny",
      "not_member",
      now - 3000,
    );
    await insertEvent(
      "aza_4",
      alice.userId,
      aliceGrant.grantId,
      "shared.write",
      "portfolio_book",
      "book_alice",
      "deny",
      "forbidden_role",
      now - 4000,
    );
    await insertEvent(
      "aza_5",
      alice.userId,
      aliceGrant.grantId,
      "personal.tx.write",
      "personal",
      "fund_deleted",
      "deny",
      "resource_constrained",
      now - 5000,
    );
    await insertEvent(
      "aza_bob",
      bob.userId,
      bobGrant.grantId,
      "personal.tx.write",
      "personal",
      "fund_bob",
      "allow",
      null,
      now,
    );

    // Full list for Alice: newest first, strictly isolated from Bob.
    const allRes = await callOnRequest(
      auditEventsGet,
      new Request("http://localhost/api/oauth/audit-events", {
        headers: { Cookie: alice.cookie },
      }),
      env,
    );
    expect(allRes.status).toBe(200);
    const allBody = await readJson<AuditEventResponse>(allRes);
    expect(allBody.events.map((e) => e.id)).toEqual([
      "aza_1",
      "aza_2",
      "aza_3",
      "aza_4",
      "aza_5",
    ]);

    expect(allBody.events[0]).toMatchObject({
      client_name: "Gemini Connector",
      grant_revoked: true,
      resource_label: "現金錢包",
      decision: "allow",
    });
    expect(allBody.events[1].resource_label).toBe("家庭帳本");
    // Foreign ledger -> null
    expect(allBody.events[2].resource_label).toBeNull();
    // Owned portfolio book -> resolved
    expect(allBody.events[3].resource_label).toBe("存股投資簿");
    // Deleted/missing funding -> null
    expect(allBody.events[4].resource_label).toBeNull();

    // Filter by decision=allow
    const allowRes = await callOnRequest(
      auditEventsGet,
      new Request("http://localhost/api/oauth/audit-events?decision=allow", {
        headers: { Cookie: alice.cookie },
      }),
      env,
    );
    const allowBody = await readJson<AuditEventResponse>(allowRes);
    expect(allowBody.events.map((e) => e.id)).toEqual(["aza_1"]);

    // Filter by decision=deny
    const denyRes = await callOnRequest(
      auditEventsGet,
      new Request("http://localhost/api/oauth/audit-events?decision=deny", {
        headers: { Cookie: alice.cookie },
      }),
      env,
    );
    const denyBody = await readJson<AuditEventResponse>(denyRes);
    expect(denyBody.events.map((e) => e.id)).toEqual([
      "aza_2",
      "aza_3",
      "aza_4",
      "aza_5",
    ]);

    // Filter by foreign grant_id returns []
    const foreignGrantRes = await callOnRequest(
      auditEventsGet,
      new Request(
        `http://localhost/api/oauth/audit-events?grant_id=${encodeURIComponent(bobGrant.grantId)}`,
        { headers: { Cookie: alice.cookie } },
      ),
      env,
    );
    const foreignGrantBody =
      await readJson<AuditEventResponse>(foreignGrantRes);
    expect(foreignGrantBody.events).toEqual([]);

    // Limit clamping: 0 -> 1, 999 -> 100, abc -> 50
    const limitZeroRes = await callOnRequest(
      auditEventsGet,
      new Request("http://localhost/api/oauth/audit-events?limit=0", {
        headers: { Cookie: alice.cookie },
      }),
      env,
    );
    const limitZeroBody = await readJson<AuditEventResponse>(limitZeroRes);
    expect(limitZeroBody.events).toHaveLength(1);

    const limitAbcRes = await callOnRequest(
      auditEventsGet,
      new Request("http://localhost/api/oauth/audit-events?limit=abc", {
        headers: { Cookie: alice.cookie },
      }),
      env,
    );
    const limitAbcBody = await readJson<AuditEventResponse>(limitAbcRes);
    expect(limitAbcBody.events).toHaveLength(5);

    const limitLargeRes = await callOnRequest(
      auditEventsGet,
      new Request("http://localhost/api/oauth/audit-events?limit=999", {
        headers: { Cookie: alice.cookie },
      }),
      env,
    );
    const limitLargeBody = await readJson<AuditEventResponse>(limitLargeRes);
    expect(limitLargeBody.events).toHaveLength(5);
  });

  it("chunks enrichment beyond 80 distinct resource IDs and resolves legacy owner-only containers", async () => {
    const alice = await registerUser(env, "chunk@example.com", "Chunk");
    const { grantId } = await createGrantAndToken(
      env,
      alice.cookie,
      "Chunk Agent",
    );
    const now = Date.now();

    // Legacy owner-only ledger and portfolio_book (no member rows).
    await env.DB.prepare(
      `INSERT INTO ledgers (user_id, id, name, start_date, status, sharing_paused, allow_mcp_access, updated_at, is_deleted)
       VALUES (?, 'led_legacy', '舊版擁有者帳本', '2026-01-01', 'open', 0, 1, ?, 0)`,
    )
      .bind(alice.userId, now)
      .run();
    await env.DB.prepare(
      `INSERT INTO portfolio_books (user_id, id, name, currency, status, sharing_paused, allow_mcp_access, updated_at, is_deleted)
       VALUES (?, 'book_legacy', '舊版擁有者投資簿', 'TWD', 'open', 0, 1, ?, 0)`,
    )
      .bind(alice.userId, now)
      .run();

    // Seed 85 distinct personal funding_locations + audit events (> CHUNK_SIZE=80).
    const stmts: D1PreparedStatement[] = [];
    for (let i = 1; i <= 85; i += 1) {
      const fid = `fund_c_${i}`;
      stmts.push(
        env.DB.prepare(
          `INSERT INTO funding_locations (id, user_id, name, kind, currency, is_deleted, updated_at)
           VALUES (?, ?, ?, 'cash', 'TWD', 0, ?)`,
        ).bind(fid, alice.userId, `水箱${i}`, now),
      );
      stmts.push(
        env.DB.prepare(
          `INSERT INTO authz_audit_events (
            id, user_id, principal_kind, grant_id, capability,
            resource_type, resource_id, decision, reason, created_at
          ) VALUES (?, ?, 'oauth_grant', ?, 'personal.tx.write', 'personal', ?, 'allow', NULL, ?)`,
        ).bind(`aza_c_${i}`, alice.userId, grantId, fid, now - i),
      );
    }
    stmts.push(
      env.DB.prepare(
        `INSERT INTO authz_audit_events (
          id, user_id, principal_kind, grant_id, capability,
          resource_type, resource_id, decision, reason, created_at
        ) VALUES ('aza_led_legacy', ?, 'oauth_grant', ?, 'ledger.expense.write', 'ledger', 'led_legacy', 'deny', 'resource_constrained', ?)`,
      ).bind(alice.userId, grantId, now + 1),
    );
    stmts.push(
      env.DB.prepare(
        `INSERT INTO authz_audit_events (
          id, user_id, principal_kind, grant_id, capability,
          resource_type, resource_id, decision, reason, created_at
        ) VALUES ('aza_book_legacy', ?, 'oauth_grant', ?, 'shared.write', 'portfolio_book', 'book_legacy', 'deny', 'forbidden_role', ?)`,
      ).bind(alice.userId, grantId, now + 2),
    );
    await env.DB.batch(stmts);

    const res = await callOnRequest(
      auditEventsGet,
      new Request("http://localhost/api/oauth/audit-events?limit=100", {
        headers: { Cookie: alice.cookie },
      }),
      env,
    );
    expect(res.status).toBe(200);
    const body = await readJson<AuditEventResponse>(res);
    expect(body.events).toHaveLength(87);

    const byId = new Map(body.events.map((e) => [e.id, e]));
    expect(byId.get("aza_led_legacy")?.resource_label).toBe("舊版擁有者帳本");
    expect(byId.get("aza_book_legacy")?.resource_label).toBe(
      "舊版擁有者投資簿",
    );
    expect(byId.get("aza_c_1")?.resource_label).toBe("水箱1");
    expect(byId.get("aza_c_85")?.resource_label).toBe("水箱85");
  });
});

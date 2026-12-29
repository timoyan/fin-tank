/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { issueSession } from "#fn/authn";
import {
  bareRequest,
  callOnRequest,
  cookieFromSetCookie,
  disposeWorkersTestPlatform,
  jsonRequest,
  readJson,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../test/harness";
import { onRequestPost as revokeAllGrantsPost } from "../oauth/grants/revoke-all";
import { onRequestGet as auditEventsGet } from "./audit-events";
import { onRequestPost as emailChangeConfirmPost } from "./email-change/confirm";
import { onRequestPost as emailChangeRequestPost } from "./email-change/request";
import { onRequestDelete as identityDelete } from "./identities/[id]";
import { onRequestPost as addPasswordPost } from "./password/add";
import { onRequestGet as sessionsGet } from "./sessions";
import { onRequestDelete as sessionDelete } from "./sessions/[id]";
import { onRequestPost as revokeOthersPost } from "./sessions/revoke-others";

async function seedUserWithSessions(
  env: WorkersTestEnv,
  email: string,
  options?: { withPassword?: boolean; sessionCount?: number; now?: number },
) {
  const now = options?.now ?? Date.now();
  const userId = `usr_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  await env.DB.prepare(
    `INSERT INTO users (id, email, nickname, email_verified, status, created_at)
     VALUES (?, ?, 'Tester', 1, 'active', ?)`,
  )
    .bind(userId, email, now)
    .run();

  if (options?.withPassword) {
    await env.DB.prepare(
      `INSERT INTO user_password_credentials (user_id, password_hash, updated_at)
       VALUES (?, 'scrypt:dummy:hash', ?)`,
    )
      .bind(userId, now)
      .run();
  }

  const sessions: Array<{ id: string; cookie: string }> = [];
  const count = options?.sessionCount ?? 1;
  for (let i = 0; i < count; i++) {
    const req = new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "User-Agent": `Device-${i + 1}` },
    });
    const issued = await issueSession(env.DB, userId, req, { now });
    if (!issued.ok) throw new Error("Failed to issue session");
    const cookie = cookieFromSetCookie(issued.setCookie);
    if (!cookie) throw new Error("Missing session cookie");
    sessions.push({ id: issued.sessionId, cookie });
  }
  return { userId, sessions };
}

describe("Workers API: 153-authn-session-ops", () => {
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

  it("lists active sessions, blocks self-revocation, revokes single session, and revokes others", async () => {
    const { userId, sessions } = await seedUserWithSessions(
      env,
      "sess@example.com",
      { sessionCount: 3 },
    );
    const [s1, s2, s3] = sessions;

    // Insert an expired session that must be filtered out and pruned.
    const expiredAt = Date.now() - 10_000;
    await env.DB.prepare(
      `INSERT INTO sessions (id, user_id, token_hash, authenticated_at, last_seen_at, idle_expires_at, expires_at, device_summary, created_at)
       VALUES ('sess_expired', ?, 'expired_hash', ?, ?, ?, ?, 'Old Device', ?)`,
    )
      .bind(userId, expiredAt, expiredAt, expiredAt, expiredAt, expiredAt)
      .run();

    const listRes = await callOnRequest(
      sessionsGet,
      bareRequest("http://localhost/api/auth/sessions", "GET", s1.cookie),
      env,
    );
    expect(listRes.status).toBe(200);
    const listBody = await readJson<{
      sessions: Array<{ id: string; is_current: boolean }>;
    }>(listRes);
    expect(listBody.sessions).toHaveLength(3);
    expect(listBody.sessions[0].id).toBe(s1.id);
    expect(listBody.sessions[0].is_current).toBe(true);

    // Self-revocation blocked with 400.
    const selfDel = await callOnRequest(
      sessionDelete,
      bareRequest(
        `http://localhost/api/auth/sessions/${s1.id}`,
        "DELETE",
        s1.cookie,
      ),
      env,
      { id: s1.id },
    );
    expect(selfDel.status).toBe(400);
    const selfBody = await readJson<{ code?: string }>(selfDel);
    expect(selfBody.code).toBe("cannot_revoke_current_session");

    // Revoke single other session (s2).
    const delRes = await callOnRequest(
      sessionDelete,
      bareRequest(
        `http://localhost/api/auth/sessions/${s2.id}`,
        "DELETE",
        s1.cookie,
      ),
      env,
      { id: s2.id },
    );
    expect(delRes.status).toBe(200);

    // s2 is immediately rejected.
    const s2Check = await callOnRequest(
      sessionsGet,
      bareRequest("http://localhost/api/auth/sessions", "GET", s2.cookie),
      env,
    );
    expect(s2Check.status).toBe(401);

    // Revoke remaining others (s3).
    const revOthersRes = await callOnRequest(
      revokeOthersPost,
      jsonRequest(
        "http://localhost/api/auth/sessions/revoke-others",
        "POST",
        {},
        s1.cookie,
      ),
      env,
    );
    expect(revOthersRes.status).toBe(200);
    const revOthersBody = await readJson<{ revoked_count: number }>(
      revOthersRes,
    );
    expect(revOthersBody.revoked_count).toBe(1);

    const s3Check = await callOnRequest(
      sessionsGet,
      bareRequest("http://localhost/api/auth/sessions", "GET", s3.cookie),
      env,
    );
    expect(s3Check.status).toBe(401);
  });

  it("enforces step-up and 409 duplicate check on POST /api/auth/password/add, revokes others, and writes audit event without secret", async () => {
    const staleNow = Date.now() - 15 * 60 * 1000;
    const { userId, sessions } = await seedUserWithSessions(
      env,
      "pwless@example.com",
      { withPassword: false, sessionCount: 2, now: staleNow },
    );
    const [s1, s2] = sessions;

    // Stale session -> 403 step_up_required
    const staleRes = await callOnRequest(
      addPasswordPost,
      jsonRequest(
        "http://localhost/api/auth/password/add",
        "POST",
        { new_password: "my-secret-password-99" },
        s1.cookie,
      ),
      env,
    );
    expect(staleRes.status).toBe(403);
    expect((await readJson<{ code: string }>(staleRes)).code).toBe(
      "step_up_required",
    );

    // Refresh step-up on s1.
    await env.DB.prepare(
      "UPDATE sessions SET authenticated_at = ? WHERE id = ?",
    )
      .bind(Date.now(), s1.id)
      .run();

    const okRes = await callOnRequest(
      addPasswordPost,
      jsonRequest(
        "http://localhost/api/auth/password/add",
        "POST",
        { new_password: "my-secret-password-99" },
        s1.cookie,
      ),
      env,
    );
    expect(okRes.status).toBe(200);

    // Calling again fails with 409.
    const dupRes = await callOnRequest(
      addPasswordPost,
      jsonRequest(
        "http://localhost/api/auth/password/add",
        "POST",
        { new_password: "another-password-99" },
        s1.cookie,
      ),
      env,
    );
    expect(dupRes.status).toBe(409);

    // Other session s2 must be revoked.
    const s2Check = await callOnRequest(
      sessionsGet,
      bareRequest("http://localhost/api/auth/sessions", "GET", s2.cookie),
      env,
    );
    expect(s2Check.status).toBe(401);

    // Audit event recorded without leaking password.
    const auditRes = await callOnRequest(
      auditEventsGet,
      bareRequest("http://localhost/api/auth/audit-events", "GET", s1.cookie),
      env,
    );
    expect(auditRes.status).toBe(200);
    const rawAudit = await auditRes.text();
    expect(rawAudit).toContain("password_add");
    expect(rawAudit).not.toContain("my-secret-password-99");
    expect(rawAudit).not.toContain("scrypt:");

    // Verify user_password_credentials exists.
    const cred = await env.DB.prepare(
      "SELECT user_id FROM user_password_credentials WHERE user_id = ?",
    )
      .bind(userId)
      .first();
    expect(cred).not.toBeNull();
  });

  it("handles email change request + confirm atomically and revokes other sessions", async () => {
    const { userId, sessions } = await seedUserWithSessions(
      env,
      "old@example.com",
      { withPassword: true, sessionCount: 2 },
    );
    const [s1, s2] = sessions;

    const reqRes = await callOnRequest(
      emailChangeRequestPost,
      jsonRequest(
        "http://localhost/api/auth/email-change/request",
        "POST",
        { new_email: "new@example.com" },
        s1.cookie,
      ),
      env,
    );
    expect(reqRes.status).toBe(200);
    const reqBody = await readJson<{ preview_link?: string }>(reqRes);
    expect(reqBody.preview_link).toBeTruthy();

    const token = new URL(reqBody.preview_link as string).searchParams.get(
      "emailChangeToken",
    );
    expect(token).toBeTruthy();

    const confirmRes = await callOnRequest(
      emailChangeConfirmPost,
      jsonRequest(
        "http://localhost/api/auth/email-change/confirm",
        "POST",
        { token },
        s1.cookie,
      ),
      env,
    );
    expect(confirmRes.status).toBe(200);
    expect((await readJson<{ email: string }>(confirmRes)).email).toBe(
      "new@example.com",
    );

    const userRow = await env.DB.prepare("SELECT email FROM users WHERE id = ?")
      .bind(userId)
      .first<{ email: string }>();
    expect(userRow?.email).toBe("new@example.com");

    // Reusing the same token must fail.
    const replayRes = await callOnRequest(
      emailChangeConfirmPost,
      jsonRequest(
        "http://localhost/api/auth/email-change/confirm",
        "POST",
        { token },
        s1.cookie,
      ),
      env,
    );
    expect(replayRes.status).toBe(400);

    // Other session s2 must be revoked.
    const s2Check = await callOnRequest(
      sessionsGet,
      bareRequest("http://localhost/api/auth/sessions", "GET", s2.cookie),
      env,
    );
    expect(s2Check.status).toBe(401);

    // Confirming an already-used token from another browser must NOT revoke remaining s1.
    const replayNoCookie = await callOnRequest(
      emailChangeConfirmPost,
      jsonRequest("http://localhost/api/auth/email-change/confirm", "POST", {
        token,
      }),
      env,
    );
    expect(replayNoCookie.status).toBe(400);

    const s1StillValid = await callOnRequest(
      sessionsGet,
      bareRequest("http://localhost/api/auth/sessions", "GET", s1.cookie),
      env,
    );
    expect(s1StillValid.status).toBe(200);
  });

  it("enforces step-up on DELETE /api/auth/identities/:id and POST /api/oauth/grants/revoke-all", async () => {
    const staleNow = Date.now() - 15 * 60 * 1000;
    const { userId, sessions } = await seedUserWithSessions(
      env,
      "stepup@example.com",
      { withPassword: true, sessionCount: 1, now: staleNow },
    );
    const [s1] = sessions;

    await env.DB.prepare(
      `INSERT INTO user_federated_identities (id, user_id, issuer, subject, email_snapshot, created_at)
       VALUES ('fid_1', ?, 'https://accounts.google.com', 'sub_1', 'stepup@example.com', ?)`,
    )
      .bind(userId, staleNow)
      .run();

    await env.DB.prepare(
      `INSERT INTO oauth_clients (client_id, name, redirect_uris, is_active, created_at)
       VALUES ('cli_mcp', 'Test Agent', '["https://agent.example/cb"]', 1, ?)`,
    )
      .bind(staleNow)
      .run();
    await env.DB.prepare(
      `INSERT INTO oauth_grants (id, user_id, client_id, scopes, created_at, revoked_at)
       VALUES ('grt_1', ?, 'cli_mcp', 'read', ?, NULL)`,
    )
      .bind(userId, staleNow)
      .run();
    await env.DB.prepare(
      `INSERT INTO oauth_access_tokens (token_hash, user_id, client_id, grant_id, scopes, expires_at, revoked_at, created_at)
       VALUES ('acc_1', ?, 'cli_mcp', 'grt_1', 'read', ?, NULL, ?)`,
    )
      .bind(userId, Date.now() + 3600_000, staleNow)
      .run();

    const staleUnlink = await callOnRequest(
      identityDelete,
      bareRequest(
        "http://localhost/api/auth/identities/fid_1",
        "DELETE",
        s1.cookie,
      ),
      env,
      { id: "fid_1" },
    );
    expect(staleUnlink.status).toBe(403);

    const staleRevokeAll = await callOnRequest(
      revokeAllGrantsPost,
      jsonRequest(
        "http://localhost/api/oauth/grants/revoke-all",
        "POST",
        {},
        s1.cookie,
      ),
      env,
    );
    expect(staleRevokeAll.status).toBe(403);

    // Refresh step-up.
    await env.DB.prepare(
      "UPDATE sessions SET authenticated_at = ? WHERE id = ?",
    )
      .bind(Date.now(), s1.id)
      .run();

    const okRevokeAll = await callOnRequest(
      revokeAllGrantsPost,
      jsonRequest(
        "http://localhost/api/oauth/grants/revoke-all",
        "POST",
        {},
        s1.cookie,
      ),
      env,
    );
    expect(okRevokeAll.status).toBe(200);
    expect(
      (await readJson<{ revoked_count: number }>(okRevokeAll)).revoked_count,
    ).toBe(1);

    const okUnlink = await callOnRequest(
      identityDelete,
      bareRequest(
        "http://localhost/api/auth/identities/fid_1",
        "DELETE",
        s1.cookie,
      ),
      env,
      { id: "fid_1" },
    );
    expect(okUnlink.status).toBe(200);
  });
});

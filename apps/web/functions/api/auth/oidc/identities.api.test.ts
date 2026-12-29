/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  hashPassword,
  issueSession,
  newId,
  OIDC_PENDING_COOKIE,
  OIDC_STATE_COOKIE,
  STEP_UP_WINDOW_MS,
  setOidcClientAdapterForTesting,
} from "../../../lib/authn";
import {
  callOnRequest,
  disposeWorkersTestPlatform,
  jsonRequest,
  readJson,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../../test/harness";
import { onRequestGet as identitiesGet } from "../identities";
import { onRequestDelete as identityDelete } from "../identities/[id]";
import { onRequestDelete as passkeyDelete } from "../passkeys/[id]";
import { onRequestPost as stepUpPasskeyVerify } from "../step-up/passkey/verify";
import { onRequestPost as stepUpPasswordPost } from "../step-up/password";
import { onRequestGet as oidcCallback } from "./[provider]/callback";
import { onRequestGet as oidcStart } from "./[provider]/start";
import { onRequestPost as pendingCancel } from "./pending-link/cancel";
import { onRequestPost as pendingConfirm } from "./pending-link/confirm";
import { onRequestGet as pendingGet } from "./pending-link/index";

const GOOGLE_ISSUER = "https://accounts.google.com";

function oidcEnv(env: WorkersTestEnv) {
  return {
    ...env,
    OIDC_GOOGLE_CLIENT_ID: "test-google-client-id",
    OIDC_GOOGLE_CLIENT_SECRET: "test-google-client-secret",
  };
}

function getSetCookies(res: Response): string[] {
  const anyHeaders = res.headers as Headers & { getSetCookie?: () => string[] };
  if (typeof anyHeaders.getSetCookie === "function") {
    return anyHeaders.getSetCookie();
  }
  const single = res.headers.get("Set-Cookie");
  return single ? [single] : [];
}

function extractCookiePair(cookies: string[], name: string): string {
  for (const raw of cookies) {
    const first = raw.split(";")[0]?.trim() || "";
    if (first.startsWith(`${name}=`)) return first;
  }
  return "";
}

describe("Workers API OIDC identities, step-up & lockout prevention (US4)", () => {
  let env: WorkersTestEnv;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  }, 60_000);

  afterAll(async () => {
    setOidcClientAdapterForTesting(null);
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
    setOidcClientAdapterForTesting({
      async buildAuthorizationUrl({ state }) {
        return {
          authorizationUrl: `https://accounts.google.com/o/oauth2/v2/auth?state=${state}`,
          nonce: "n",
          codeVerifier: "v",
        };
      },
      async exchangeCallback() {
        return {
          issuer: GOOGLE_ISSUER,
          subject: "google-sub-link-1",
          email: "alice-alt@gmail.com",
          emailVerified: true,
          name: "Alice Alt",
        };
      },
    });
  });

  it("gates link intent behind 10-minute step-up and refreshes via password", async () => {
    const userId = newId("user");
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO users (id, email, nickname, email_verified, status, created_at) VALUES (?, 'alice@example.com', 'Alice', 1, 'active', ?)",
      ).bind(userId, now),
      env.DB.prepare(
        "INSERT INTO user_password_credentials (user_id, password_hash, updated_at) VALUES (?, ?, ?)",
      ).bind(userId, await hashPassword("secret123"), now),
    ]);

    const staleSession = await issueSession(
      env.DB,
      userId,
      new Request("http://localhost/"),
      { authenticatedAt: now - STEP_UP_WINDOW_MS - 10_000 },
    );
    if (!staleSession.ok) throw new Error("expected session");
    const sessionCookie = `fin_tank_session=${encodeURIComponent(staleSession.token)}`;

    const listRes = await callOnRequest(
      identitiesGet,
      new Request("http://localhost/api/auth/identities", {
        headers: { Cookie: sessionCookie },
      }),
      oidcEnv(env),
    );
    const listBody = await readJson<{
      stepUpValid: boolean;
      hasPassword: boolean;
    }>(listRes);
    expect(listBody.stepUpValid).toBe(false);
    expect(listBody.hasPassword).toBe(true);

    // Link start rejected when stale
    const blockedStart = await callOnRequest(
      oidcStart,
      new Request("http://localhost/api/auth/oidc/google/start?intent=link", {
        headers: { Cookie: sessionCookie },
      }),
      oidcEnv(env),
      { provider: "google" },
    );
    expect(blockedStart.status).toBe(403);

    // Step-up with password refreshes authenticated_at
    const stepUpRes = await callOnRequest(
      stepUpPasswordPost,
      jsonRequest(
        "http://localhost/api/auth/step-up/password",
        "POST",
        { password: "secret123" },
        sessionCookie,
      ),
      oidcEnv(env),
    );
    expect(stepUpRes.status).toBe(200);

    // Link start now succeeds and mismatch callback creates email_mismatch pending link
    const startRes = await callOnRequest(
      oidcStart,
      new Request("http://localhost/api/auth/oidc/google/start?intent=link", {
        headers: { Cookie: sessionCookie },
      }),
      oidcEnv(env),
      { provider: "google" },
    );
    expect(startRes.status).toBe(302);
    const state =
      new URL(startRes.headers.get("Location") || "").searchParams.get(
        "state",
      ) || "";
    expect(state).toBeTruthy();
    const stateCookie = extractCookiePair(
      getSetCookies(startRes),
      OIDC_STATE_COOKIE,
    );

    const cbRes = await callOnRequest(
      oidcCallback,
      new Request(
        `http://localhost/api/auth/oidc/google/callback?state=${encodeURIComponent(state)}&code=ok`,
        { headers: { Cookie: `${sessionCookie}; ${stateCookie}` } },
      ),
      oidcEnv(env),
      { provider: "google" },
    );
    expect(cbRes.headers.get("Location")).toBe(
      "/settings?settingsTab=password&oidc_pending=confirm",
    );
    const pendingCookie = extractCookiePair(
      getSetCookies(cbRes),
      OIDC_PENDING_COOKIE,
    );

    // Check pending-link details show both addresses
    const pendingRes = await callOnRequest(
      pendingGet,
      new Request("http://localhost/api/auth/oidc/pending-link", {
        headers: { Cookie: `${sessionCookie}; ${pendingCookie}` },
      }),
      oidcEnv(env),
    );
    const pendingBody = await readJson<{
      pending: { idpEmail: string; accountEmail: string };
    }>(pendingRes);
    expect(pendingBody.pending.idpEmail).toBe("alice-alt@gmail.com");
    expect(pendingBody.pending.accountEmail).toBe("alice@example.com");

    // Seed another session to confirm revocation on link confirm
    await issueSession(env.DB, userId, new Request("http://localhost/"));

    const confirmRes = await callOnRequest(
      pendingConfirm,
      new Request("http://localhost/api/auth/oidc/pending-link/confirm", {
        method: "POST",
        headers: { Cookie: `${sessionCookie}; ${pendingCookie}` },
      }),
      oidcEnv(env),
    );
    expect(confirmRes.status).toBe(200);

    // Primary users.email is NEVER overwritten
    const userRow = await env.DB.prepare("SELECT email FROM users WHERE id = ?")
      .bind(userId)
      .first<{ email: string }>();
    expect(userRow?.email).toBe("alice@example.com");

    // Other session revoked
    const sessionsCount = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?",
    )
      .bind(userId)
      .first<{ n: number }>();
    expect(sessionsCount?.n).toBe(1);

    // Cancel on empty cookie is safe
    const cancelRes = await callOnRequest(
      pendingCancel,
      new Request("http://localhost/api/auth/oidc/pending-link/cancel", {
        method: "POST",
        headers: { Cookie: sessionCookie },
      }),
      oidcEnv(env),
    );
    expect(cancelRes.status).toBe(200);
  });

  it("blocks removing the sole remaining sign-in method (OIDC & Passkey lockout prevention)", async () => {
    const now = Date.now();
    const oidcOnlyUser = newId("user");
    const fid = newId("fid");
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO users (id, email, nickname, email_verified, status, created_at) VALUES (?, 'oidc@example.com', 'Oidc', 1, 'active', ?)",
      ).bind(oidcOnlyUser, now),
      env.DB.prepare(
        "INSERT INTO user_federated_identities (id, user_id, issuer, subject, email_snapshot, created_at) VALUES (?, ?, ?, 'sub-sole', 'oidc@example.com', ?)",
      ).bind(fid, oidcOnlyUser, GOOGLE_ISSUER, now),
    ]);
    const s1 = await issueSession(
      env.DB,
      oidcOnlyUser,
      new Request("http://localhost/"),
    );
    if (!s1.ok) throw new Error("expected session");
    const cookie1 = `fin_tank_session=${encodeURIComponent(s1.token)}`;

    const delOidc = await callOnRequest(
      identityDelete,
      new Request(`http://localhost/api/auth/identities/${fid}`, {
        method: "DELETE",
        headers: { Cookie: cookie1 },
      }),
      oidcEnv(env),
      { id: fid },
    );
    expect(delOidc.status).toBe(409);

    // Passkey-only account cannot delete last passkey
    const pkOnlyUser = newId("user");
    const pkId = newId("pk");
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO users (id, email, nickname, email_verified, status, created_at) VALUES (?, 'pk@example.com', 'Pk', 1, 'active', ?)",
      ).bind(pkOnlyUser, now),
      env.DB.prepare(
        "INSERT INTO user_passkeys (id, user_id, credential_id, public_key, counter, transports, device_type, backed_up, name, created_at) VALUES (?, ?, 'cred-1', 'pubkey', 0, '[]', 'singleDevice', 0, 'Key', ?)",
      ).bind(pkId, pkOnlyUser, now),
    ]);
    const s2 = await issueSession(
      env.DB,
      pkOnlyUser,
      new Request("http://localhost/"),
    );
    if (!s2.ok) throw new Error("expected session");
    const cookie2 = `fin_tank_session=${encodeURIComponent(s2.token)}`;

    const delPk = await callOnRequest(
      passkeyDelete,
      new Request(`http://localhost/api/auth/passkeys/${pkId}`, {
        method: "DELETE",
        headers: { Cookie: cookie2 },
      }),
      env,
      { id: pkId },
    );
    expect(delPk.status).toBe(409);
  });

  it("rejects linking an (issuer, subject) already bound to another user", async () => {
    const now = Date.now();
    const ownerId = newId("user");
    const otherId = newId("user");
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO users (id, email, nickname, email_verified, status, created_at) VALUES (?, 'owner@example.com', 'Owner', 1, 'active', ?)",
      ).bind(ownerId, now),
      env.DB.prepare(
        "INSERT INTO user_federated_identities (id, user_id, issuer, subject, email_snapshot, created_at) VALUES (?, ?, ?, 'google-sub-link-1', 'owner@example.com', ?)",
      ).bind(newId("fid"), ownerId, GOOGLE_ISSUER, now),
      env.DB.prepare(
        "INSERT INTO users (id, email, nickname, email_verified, status, created_at) VALUES (?, 'other@example.com', 'Other', 1, 'active', ?)",
      ).bind(otherId, now),
    ]);

    const otherSession = await issueSession(
      env.DB,
      otherId,
      new Request("http://localhost/"),
    );
    if (!otherSession.ok) throw new Error("expected session");
    const sessionCookie = `fin_tank_session=${encodeURIComponent(otherSession.token)}`;

    const startRes = await callOnRequest(
      oidcStart,
      new Request("http://localhost/api/auth/oidc/google/start?intent=link", {
        headers: { Cookie: sessionCookie },
      }),
      oidcEnv(env),
      { provider: "google" },
    );
    const state =
      new URL(startRes.headers.get("Location") || "").searchParams.get(
        "state",
      ) || "";
    const stateCookie = extractCookiePair(
      getSetCookies(startRes),
      OIDC_STATE_COOKIE,
    );

    const cbRes = await callOnRequest(
      oidcCallback,
      new Request(
        `http://localhost/api/auth/oidc/google/callback?state=${encodeURIComponent(state)}&code=ok`,
        { headers: { Cookie: `${sessionCookie}; ${stateCookie}` } },
      ),
      oidcEnv(env),
      { provider: "google" },
    );
    expect(cbRes.headers.get("Location")).toBe(
      "/settings?settingsTab=password&oidc_error=already_bound_other",
    );
  });

  it("handles OIDC step_up for bound vs unbound subject and enforces Passkey challenge user binding", async () => {
    const now = Date.now();
    const userA = newId("user");
    const userB = newId("user");
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO users (id, email, nickname, email_verified, status, created_at) VALUES (?, 'a@example.com', 'A', 1, 'active', ?)",
      ).bind(userA, now),
      env.DB.prepare(
        "INSERT INTO user_federated_identities (id, user_id, issuer, subject, email_snapshot, created_at) VALUES (?, ?, ?, 'google-sub-link-1', 'a@example.com', ?)",
      ).bind(newId("fid"), userA, GOOGLE_ISSUER, now),
      env.DB.prepare(
        "INSERT INTO users (id, email, nickname, email_verified, status, created_at) VALUES (?, 'b@example.com', 'B', 1, 'active', ?)",
      ).bind(userB, now),
      env.DB.prepare(
        "INSERT INTO user_federated_identities (id, user_id, issuer, subject, email_snapshot, created_at) VALUES (?, ?, ?, 'google-sub-b', 'b@example.com', ?)",
      ).bind(newId("fid"), userB, GOOGLE_ISSUER, now),
    ]);

    const sA = await issueSession(
      env.DB,
      userA,
      new Request("http://localhost/"),
      {
        authenticatedAt: now - STEP_UP_WINDOW_MS - 10_000,
      },
    );
    const sB = await issueSession(
      env.DB,
      userB,
      new Request("http://localhost/"),
      {
        authenticatedAt: now - STEP_UP_WINDOW_MS - 10_000,
      },
    );
    if (!sA.ok || !sB.ok) throw new Error("expected sessions");
    const cookieA = `fin_tank_session=${encodeURIComponent(sA.token)}`;
    const cookieB = `fin_tank_session=${encodeURIComponent(sB.token)}`;

    // Bound subject refreshes session A
    const startA = await callOnRequest(
      oidcStart,
      new Request(
        "http://localhost/api/auth/oidc/google/start?intent=step_up",
        {
          headers: { Cookie: cookieA },
        },
      ),
      oidcEnv(env),
      { provider: "google" },
    );
    const stateA =
      new URL(startA.headers.get("Location") || "").searchParams.get("state") ||
      "";
    const stateCookieA = extractCookiePair(
      getSetCookies(startA),
      OIDC_STATE_COOKIE,
    );
    const cbA = await callOnRequest(
      oidcCallback,
      new Request(
        `http://localhost/api/auth/oidc/google/callback?state=${encodeURIComponent(stateA)}&code=ok`,
        { headers: { Cookie: `${cookieA}; ${stateCookieA}` } },
      ),
      oidcEnv(env),
      { provider: "google" },
    );
    expect(cbA.headers.get("Location")).toBe(
      "/settings?settingsTab=password&oidc_step_up=ok",
    );

    // Unbound subject fails step_up for user B
    const startB = await callOnRequest(
      oidcStart,
      new Request(
        "http://localhost/api/auth/oidc/google/start?intent=step_up",
        {
          headers: { Cookie: cookieB },
        },
      ),
      oidcEnv(env),
      { provider: "google" },
    );
    const stateB =
      new URL(startB.headers.get("Location") || "").searchParams.get("state") ||
      "";
    const stateCookieB = extractCookiePair(
      getSetCookies(startB),
      OIDC_STATE_COOKIE,
    );
    const cbB = await callOnRequest(
      oidcCallback,
      new Request(
        `http://localhost/api/auth/oidc/google/callback?state=${encodeURIComponent(stateB)}&code=ok`,
        { headers: { Cookie: `${cookieB}; ${stateCookieB}` } },
      ),
      oidcEnv(env),
      { provider: "google" },
    );
    expect(cbB.headers.get("Location")).toBe(
      "/settings?settingsTab=password&oidc_error=step_up_failed",
    );

    // Passkey step-up challenge belonging to user A cannot be consumed by user B
    const chId = newId("wac");
    await env.DB.prepare(
      "INSERT INTO webauthn_challenges (id, challenge, kind, user_id, expires_at, created_at) VALUES (?, 'ch-1', 'login', ?, ?, ?)",
    )
      .bind(chId, userA, now + 300_000, now)
      .run();

    const pkVerifyB = await callOnRequest(
      stepUpPasskeyVerify,
      jsonRequest(
        "http://localhost/api/auth/step-up/passkey/verify",
        "POST",
        { challengeId: chId, response: { id: "cred-1" } },
        cookieB,
      ),
      env,
    );
    expect(pkVerifyB.status).toBe(401);
  });
});

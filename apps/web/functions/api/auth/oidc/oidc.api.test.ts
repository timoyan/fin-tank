/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  hashPassword,
  issueSession,
  newId,
  OIDC_PENDING_COOKIE,
  OIDC_STATE_COOKIE,
  OidcClaimValidationError,
  setOidcClientAdapterForTesting,
  UNVERIFIED_REGISTRATION_TTL_MS,
} from "../../../lib/authn";
import { issueVerificationToken } from "../../../lib/emailVerification";
import { createRegistrationInvite } from "../../../lib/registrationInvites";
import {
  callOnRequest,
  cookieFromSetCookie,
  disposeWorkersTestPlatform,
  jsonRequest,
  readJson,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../../test/harness";
import { onRequestPost as loginPost } from "../login";
import { onRequestPost as registerPost } from "../register";
import { onRequestGet as registerConfigGet } from "../register-config";
import { onRequestPost as verifyEmailPost } from "../verify-email";
import { onRequestGet as oidcCallback } from "./[provider]/callback";
import { onRequestGet as oidcStart } from "./[provider]/start";

const GOOGLE_ISSUER = "https://accounts.google.com";

function oidcEnv(env: WorkersTestEnv, extra?: Record<string, string>) {
  return {
    ...env,
    OIDC_GOOGLE_CLIENT_ID: "test-google-client-id",
    OIDC_GOOGLE_CLIENT_SECRET: "test-google-client-secret",
    ...extra,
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

async function startOidcFlow(
  env: WorkersTestEnv,
  query = "",
): Promise<{ state: string; stateCookie: string }> {
  const req = new Request(
    `http://localhost/api/auth/oidc/google/start${query}`,
  );
  const res = await callOnRequest(oidcStart, req, env, { provider: "google" });
  expect(res.status).toBe(302);
  const location = new URL(res.headers.get("Location") || "");
  const state = location.searchParams.get("state") || "";
  expect(state).toBeTruthy();
  const stateCookie = extractCookiePair(getSetCookies(res), OIDC_STATE_COOKIE);
  expect(stateCookie).toBeTruthy();
  return { state, stateCookie };
}

describe("Workers API OIDC sign-in, collision, takeover & expiry (US1-US3)", () => {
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
      async buildAuthorizationUrl({ redirectUri, state }) {
        const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
        url.searchParams.set("redirect_uri", redirectUri);
        url.searchParams.set("state", state);
        return {
          authorizationUrl: url.href,
          nonce: "test-nonce",
          codeVerifier: "test-verifier",
        };
      },
      async exchangeCallback() {
        return {
          issuer: GOOGLE_ISSUER,
          subject: "google-sub-default",
          email: "alice@example.com",
          emailVerified: true,
          name: "Alice",
        };
      },
    });
  });

  it("register-config hides unconfigured providers and exposes google when configured", async () => {
    const unconfiguredRes = await callOnRequest(
      registerConfigGet,
      new Request("http://localhost/api/auth/register-config"),
      env,
    );
    const unconfigured = await readJson<{ oidc_providers: unknown[] }>(
      unconfiguredRes,
    );
    expect(unconfigured.oidc_providers).toEqual([]);

    const configuredRes = await callOnRequest(
      registerConfigGet,
      new Request("http://localhost/api/auth/register-config"),
      oidcEnv(env),
    );
    const configured = await readJson<{
      oidc_providers: Array<{ id: string; label: string }>;
    }>(configuredRes);
    expect(configured.oidc_providers).toEqual([
      { id: "google", label: "Google" },
    ]);
  });

  it("rejects unknown or unconfigured providers cleanly", async () => {
    const unknownRes = await callOnRequest(
      oidcStart,
      new Request("http://localhost/api/auth/oidc/evil/start"),
      oidcEnv(env),
      { provider: "evil" },
    );
    expect(unknownRes.status).toBe(404);

    const unconfiguredRes = await callOnRequest(
      oidcStart,
      new Request("http://localhost/api/auth/oidc/google/start"),
      env,
      { provider: "google" },
    );
    expect(unconfiguredRes.status).toBe(503);
  });

  it("creates passwordless verified user in open mode and signs in on repeat visit", async () => {
    const configured = oidcEnv(env, { REGISTER_MODE: "open" });
    const flow1 = await startOidcFlow(configured);
    const cb1 = await callOnRequest(
      oidcCallback,
      new Request(
        `http://localhost/api/auth/oidc/google/callback?state=${encodeURIComponent(flow1.state)}&code=ok`,
        { headers: { Cookie: flow1.stateCookie } },
      ),
      configured,
      { provider: "google" },
    );
    expect(cb1.status).toBe(302);
    expect(cb1.headers.get("Location")).toBe("/");
    expect(
      extractCookiePair(getSetCookies(cb1), "fin_tank_session"),
    ).toBeTruthy();

    const user = await env.DB.prepare(
      "SELECT id, email, email_verified, status FROM users WHERE email = ?",
    )
      .bind("alice@example.com")
      .first<{
        id: string;
        email: string;
        email_verified: number;
        status: string;
      }>();
    expect(user?.email_verified).toBe(1);

    // No password credential created for passwordless OIDC signup
    const pw = await env.DB.prepare(
      "SELECT user_id FROM user_password_credentials WHERE user_id = ?",
    )
      .bind(user?.id)
      .first();
    expect(pw).toBeNull();

    // Replay of same state fails safely
    const replay = await callOnRequest(
      oidcCallback,
      new Request(
        `http://localhost/api/auth/oidc/google/callback?state=${encodeURIComponent(flow1.state)}&code=ok`,
        { headers: { Cookie: flow1.stateCookie } },
      ),
      configured,
      { provider: "google" },
    );
    expect(replay.status).toBe(302);
    expect(replay.headers.get("Location")).toBe(
      "/login?oidc_error=invalid_state",
    );

    // Existing linked active account signs in directly
    const flow2 = await startOidcFlow(configured);
    const cb2 = await callOnRequest(
      oidcCallback,
      new Request(
        `http://localhost/api/auth/oidc/google/callback?state=${encodeURIComponent(flow2.state)}&code=ok`,
        { headers: { Cookie: flow2.stateCookie } },
      ),
      configured,
      { provider: "google" },
    );
    expect(cb2.status).toBe(302);
    expect(cb2.headers.get("Location")).toBe("/");
  });

  it("enforces closed and invite REGISTER_MODE on new OIDC identity", async () => {
    const closedEnv = oidcEnv(env, { REGISTER_MODE: "closed" });
    const flowClosed = await startOidcFlow(closedEnv);
    const cbClosed = await callOnRequest(
      oidcCallback,
      new Request(
        `http://localhost/api/auth/oidc/google/callback?state=${encodeURIComponent(flowClosed.state)}&code=ok`,
        { headers: { Cookie: flowClosed.stateCookie } },
      ),
      closedEnv,
      { provider: "google" },
    );
    expect(cbClosed.headers.get("Location")).toBe(
      "/login?oidc_error=registration_restricted",
    );

    // Seed an existing user so bootstrap_open is false
    const ownerId = newId("user");
    await env.DB.prepare(
      "INSERT INTO users (id, email, nickname, email_verified, status, created_at) VALUES (?, ?, 'Owner', 1, 'active', ?)",
    )
      .bind(ownerId, "owner@example.com", Date.now())
      .run();
    const invite = await createRegistrationInvite(env.DB, ownerId);

    const inviteEnv = oidcEnv(env, { REGISTER_MODE: "invite" });
    const flowNoInvite = await startOidcFlow(inviteEnv);
    const cbNoInvite = await callOnRequest(
      oidcCallback,
      new Request(
        `http://localhost/api/auth/oidc/google/callback?state=${encodeURIComponent(flowNoInvite.state)}&code=ok`,
        { headers: { Cookie: flowNoInvite.stateCookie } },
      ),
      inviteEnv,
      { provider: "google" },
    );
    expect(cbNoInvite.headers.get("Location")).toBe(
      "/login?oidc_error=registration_restricted",
    );

    const flowWithInvite = await startOidcFlow(
      inviteEnv,
      `?invite_token=${encodeURIComponent(invite.token)}`,
    );
    const cbWithInvite = await callOnRequest(
      oidcCallback,
      new Request(
        `http://localhost/api/auth/oidc/google/callback?state=${encodeURIComponent(flowWithInvite.state)}&code=ok`,
        { headers: { Cookie: flowWithInvite.stateCookie } },
      ),
      inviteEnv,
      { provider: "google" },
    );
    expect(cbWithInvite.headers.get("Location")).toBe("/");
  });

  it("rejects email_unverified without creating account", async () => {
    setOidcClientAdapterForTesting({
      async buildAuthorizationUrl({ state }) {
        return {
          authorizationUrl: `https://accounts.google.com/o/oauth2/v2/auth?state=${state}`,
          nonce: "n",
          codeVerifier: "v",
        };
      },
      async exchangeCallback() {
        throw new OidcClaimValidationError(
          "email_unverified",
          "email_verified not true",
        );
      },
    });

    const configured = oidcEnv(env, { REGISTER_MODE: "open" });
    const flow = await startOidcFlow(configured);
    const cb = await callOnRequest(
      oidcCallback,
      new Request(
        `http://localhost/api/auth/oidc/google/callback?state=${encodeURIComponent(flow.state)}&code=ok`,
        { headers: { Cookie: flow.stateCookie } },
      ),
      configured,
      { provider: "google" },
    );
    expect(cb.headers.get("Location")).toBe(
      "/login?oidc_error=email_unverified",
    );
    const count = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM users",
    ).first<{
      n: number;
    }>();
    expect(count?.n).toBe(0);
  });

  it("creates collision pending link for verified account, binds on matching login, discards on wrong user", async () => {
    const aliceId = newId("user");
    const bobId = newId("user");
    const pwHash = await hashPassword("secret123");
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO users (id, email, nickname, email_verified, status, created_at) VALUES (?, 'alice@example.com', 'Alice', 1, 'active', ?)",
      ).bind(aliceId, now),
      env.DB.prepare(
        "INSERT INTO user_password_credentials (user_id, password_hash, updated_at) VALUES (?, ?, ?)",
      ).bind(aliceId, pwHash, now),
      env.DB.prepare(
        "INSERT INTO users (id, email, nickname, email_verified, status, created_at) VALUES (?, 'bob@example.com', 'Bob', 1, 'active', ?)",
      ).bind(bobId, now),
      env.DB.prepare(
        "INSERT INTO user_password_credentials (user_id, password_hash, updated_at) VALUES (?, ?, ?)",
      ).bind(bobId, pwHash, now),
    ]);
    await issueSession(env.DB, aliceId, new Request("http://localhost/"));

    const configured = oidcEnv(env, { REGISTER_MODE: "open" });

    // 1. Bob signs in with Alice's pending cookie -> discarded, NOT attached to Bob
    const flow1 = await startOidcFlow(configured);
    const cb1 = await callOnRequest(
      oidcCallback,
      new Request(
        `http://localhost/api/auth/oidc/google/callback?state=${encodeURIComponent(flow1.state)}&code=ok`,
        { headers: { Cookie: flow1.stateCookie } },
      ),
      configured,
      { provider: "google" },
    );
    expect(cb1.headers.get("Location")).toBe("/login?oidc=link_required");
    const pendingCookie1 = extractCookiePair(
      getSetCookies(cb1),
      OIDC_PENDING_COOKIE,
    );
    expect(pendingCookie1).toBeTruthy();

    const bobLoginRes = await callOnRequest(
      loginPost,
      jsonRequest(
        "http://localhost/api/auth/login",
        "POST",
        { email: "bob@example.com", password: "secret123" },
        pendingCookie1,
      ),
      env,
    );
    expect(bobLoginRes.status).toBe(200);
    const bobLinks = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM user_federated_identities WHERE user_id = ?",
    )
      .bind(bobId)
      .first<{ n: number }>();
    expect(bobLinks?.n).toBe(0);

    // 2. Alice signs in with her own pending cookie -> linked & other sessions revoked
    const flow2 = await startOidcFlow(configured);
    const cb2 = await callOnRequest(
      oidcCallback,
      new Request(
        `http://localhost/api/auth/oidc/google/callback?state=${encodeURIComponent(flow2.state)}&code=ok`,
        { headers: { Cookie: flow2.stateCookie } },
      ),
      configured,
      { provider: "google" },
    );
    const pendingCookie2 = extractCookiePair(
      getSetCookies(cb2),
      OIDC_PENDING_COOKIE,
    );
    const aliceLoginRes = await callOnRequest(
      loginPost,
      jsonRequest(
        "http://localhost/api/auth/login",
        "POST",
        { email: "alice@example.com", password: "secret123" },
        pendingCookie2,
      ),
      env,
    );
    expect(aliceLoginRes.status).toBe(200);
    const aliceBody = await readJson<{ oidcLinked: boolean }>(aliceLoginRes);
    expect(aliceBody.oidcLinked).toBe(true);
    expect(
      cookieFromSetCookie(aliceLoginRes.headers.get("Set-Cookie") || ""),
    ).toBeTruthy();

    const aliceSessions = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?",
    )
      .bind(aliceId)
      .first<{ n: number }>();
    expect(aliceSessions?.n).toBe(1);
  });

  it("atomically takes over non-expired unverified shell and wipes old credentials", async () => {
    const userId = newId("user");
    const now = Date.now();
    const pwHash = await hashPassword("old-password");
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO users (id, email, nickname, email_verified, status, created_at) VALUES (?, 'alice@example.com', 'Shell', 0, 'active', ?)",
      ).bind(userId, now),
      env.DB.prepare(
        "INSERT INTO user_password_credentials (user_id, password_hash, updated_at) VALUES (?, ?, ?)",
      ).bind(userId, pwHash, now),
    ]);
    await issueVerificationToken(env.DB, userId);

    const configured = oidcEnv(env, { REGISTER_MODE: "open" });
    const flow = await startOidcFlow(configured);
    const cb = await callOnRequest(
      oidcCallback,
      new Request(
        `http://localhost/api/auth/oidc/google/callback?state=${encodeURIComponent(flow.state)}&code=ok`,
        { headers: { Cookie: flow.stateCookie } },
      ),
      configured,
      { provider: "google" },
    );
    expect(cb.headers.get("Location")).toBe("/");

    const user = await env.DB.prepare(
      "SELECT email_verified FROM users WHERE id = ?",
    )
      .bind(userId)
      .first<{ email_verified: number }>();
    expect(user?.email_verified).toBe(1);

    const oldPw = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM user_password_credentials WHERE user_id = ?",
    )
      .bind(userId)
      .first<{ n: number }>();
    expect(oldPw?.n).toBe(0);

    const linked = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM user_federated_identities WHERE user_id = ?",
    )
      .bind(userId)
      .first<{ n: number }>();
    expect(linked?.n).toBe(1);
  });

  it("purges expired unverified registration (>1h) on verify-email and register", async () => {
    const userId = newId("user");
    const expiredCreatedAt = Date.now() - UNVERIFIED_REGISTRATION_TTL_MS - 5000;
    await env.DB.prepare(
      "INSERT INTO users (id, email, nickname, email_verified, status, created_at) VALUES (?, 'stale@example.com', 'Stale', 0, 'active', ?)",
    )
      .bind(userId, expiredCreatedAt)
      .run();
    const token = await issueVerificationToken(env.DB, userId);
    expect(token).toBeTruthy();

    const verifyRes = await callOnRequest(
      verifyEmailPost,
      jsonRequest("http://localhost/api/auth/verify-email", "POST", { token }),
      env,
    );
    expect(verifyRes.status).toBe(400);

    const gone = await env.DB.prepare("SELECT id FROM users WHERE id = ?")
      .bind(userId)
      .first();
    expect(gone).toBeNull();

    // Clean re-registration succeeds after purge
    const regRes = await callOnRequest(
      registerPost,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        email: "stale@example.com",
        password: "newpassword123",
        nickname: "Fresh",
      }),
      { ...env, REGISTER_MODE: "open" },
    );
    expect(regRes.status).toBe(200);
    const recreated = await env.DB.prepare(
      "SELECT nickname FROM users WHERE email = 'stale@example.com'",
    ).first<{ nickname: string }>();
    expect(recreated?.nickname).toBe("Fresh");
  });

  it("rejects callback with missing browser cookie or wrong provider", async () => {
    const configured = oidcEnv(env, { REGISTER_MODE: "open" });
    const flow = await startOidcFlow(configured);

    const noCookie = await callOnRequest(
      oidcCallback,
      new Request(
        `http://localhost/api/auth/oidc/google/callback?state=${encodeURIComponent(flow.state)}&code=ok`,
      ),
      configured,
      { provider: "google" },
    );
    expect(noCookie.status).toBe(302);
    expect(noCookie.headers.get("Location")).toBe(
      "/login?oidc_error=invalid_state",
    );

    const wrongProvider = await callOnRequest(
      oidcCallback,
      new Request(
        `http://localhost/api/auth/oidc/evil/callback?state=${encodeURIComponent(flow.state)}&code=ok`,
        { headers: { Cookie: flow.stateCookie } },
      ),
      configured,
      { provider: "evil" },
    );
    expect(wrongProvider.status).toBe(404);
  });

  it("preserves non-default redirect target on verified collision redirect", async () => {
    const aliceId = newId("user");
    const now = Date.now();
    await env.DB.prepare(
      "INSERT INTO users (id, email, nickname, email_verified, status, created_at) VALUES (?, 'alice@example.com', 'Alice', 1, 'active', ?)",
    )
      .bind(aliceId, now)
      .run();

    const configured = oidcEnv(env, { REGISTER_MODE: "open" });
    const flow = await startOidcFlow(configured, "?redirect=%2Fsettings");
    const cb = await callOnRequest(
      oidcCallback,
      new Request(
        `http://localhost/api/auth/oidc/google/callback?state=${encodeURIComponent(flow.state)}&code=ok`,
        { headers: { Cookie: flow.stateCookie } },
      ),
      configured,
      { provider: "google" },
    );
    expect(cb.headers.get("Location")).toBe(
      "/login?oidc=link_required&redirect=%2Fsettings",
    );
  });
});

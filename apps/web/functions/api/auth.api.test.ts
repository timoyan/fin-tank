/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashToken, newId } from "../lib/auth";
import { AUTH_LOGIN_EMAIL_MAX, authRateBucketKey } from "../lib/authRateLimit";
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
} from "../test/harness";
import { onRequestPost as login } from "./auth/login";
import { onRequestPost as logout } from "./auth/logout";
import { onRequestGet as me } from "./auth/me";
import { onRequestPost as register } from "./auth/register";
import { onRequestGet as ratesGet } from "./rates";
import { onRequestGet as syncGet } from "./sync";

describe("Workers API A1 auth", () => {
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

  it("register → login → me → logout; wrong password 401; sync/rates without cookie 401", async () => {
    const email = "auth-a1@example.com";
    const password = "password123";
    const nickname = "AuthA1";

    const regRes = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        email,
        password,
        nickname,
      }),
      env,
    );
    expect(regRes.status).toBe(200);
    const regBody = await readJson<{
      user: { id: string; email: string; nickname: string };
    }>(regRes);
    expect(regBody.user.email).toBe(email);
    expect(regBody.user.nickname).toBe(nickname);
    const regCookie = cookieFromSetCookie(regRes.headers.get("Set-Cookie"));
    expect(regCookie).toMatch(/^fin_tank_session=/);

    const meAfterReg = await callOnRequest(
      me,
      bareRequest("http://localhost/api/auth/me", "GET", regCookie),
      env,
    );
    expect(meAfterReg.status).toBe(200);
    expect(
      (await readJson<{ user: { email: string } }>(meAfterReg)).user.email,
    ).toBe(email);

    const badLogin = await callOnRequest(
      login,
      jsonRequest("http://localhost/api/auth/login", "POST", {
        email,
        password: "wrong-password",
      }),
      env,
    );
    expect(badLogin.status).toBe(401);

    const loginRes = await callOnRequest(
      login,
      jsonRequest("http://localhost/api/auth/login", "POST", {
        email,
        password,
      }),
      env,
    );
    expect(loginRes.status).toBe(200);
    const loginBody = await readJson<{
      user: { email: string };
      token?: string;
    }>(loginRes);
    expect(loginBody.user.email).toBe(email);
    expect(loginBody.token).toBeUndefined();
    const loginCookie = cookieFromSetCookie(loginRes.headers.get("Set-Cookie"));
    expect(loginCookie).toMatch(/^fin_tank_session=/);

    const meOk = await callOnRequest(
      me,
      bareRequest("http://localhost/api/auth/me", "GET", loginCookie),
      env,
    );
    expect(meOk.status).toBe(200);

    const syncUnauth = await callOnRequest(
      syncGet,
      bareRequest("http://localhost/api/sync"),
      env,
    );
    expect(syncUnauth.status).toBe(401);

    const ratesUnauth = await callOnRequest(
      ratesGet,
      bareRequest("http://localhost/api/rates"),
      env,
    );
    expect(ratesUnauth.status).toBe(401);

    const logoutRes = await callOnRequest(
      logout,
      jsonRequest("http://localhost/api/auth/logout", "POST", {}, loginCookie),
      env,
    );
    expect(logoutRes.status).toBe(200);
    const clearCookie = logoutRes.headers.get("Set-Cookie") || "";
    expect(clearCookie).toMatch(/fin_tank_session=/);
    expect(clearCookie).toMatch(/Max-Age=0/);

    const meAfterLogout = await callOnRequest(
      me,
      bareRequest("http://localhost/api/auth/me", "GET", loginCookie),
      env,
    );
    expect(meAfterLogout.status).toBe(401);
  });

  it("duplicate register returns 200 (anti-enumeration)", async () => {
    const body = {
      email: "dup@example.com",
      password: "password123",
      nickname: "Dup",
    };
    const first = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", body),
      env,
    );
    expect(first.status).toBe(200);

    const second = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", body),
      env,
    );
    expect(second.status).toBe(200);
    const result = await readJson<{
      message: string;
      user?: { email: string };
    }>(second);
    expect(result.message).toContain("Registration successful");
    expect(result.user).toBeUndefined();
  });

  it("unverified and unknown login share the same 401", async () => {
    const email = "unverified@example.com";
    const reg = await callOnRequest(
      register,
      jsonRequestWithHeaders(
        "http://localhost/api/auth/register",
        "POST",
        { email, password: "password123", nickname: "Unv" },
        { "X-Force-Unverified": "1" },
      ),
      env,
    );
    expect(reg.status).toBe(200);

    const unverified = await callOnRequest(
      login,
      jsonRequest("http://localhost/api/auth/login", "POST", {
        email,
        password: "password123",
      }),
      env,
    );
    expect(unverified.status).toBe(401);
    expect(unverified.headers.get("Set-Cookie")).toBeNull();
    const unverifiedBody = await readJson<{ error: string }>(unverified);

    const unknown = await callOnRequest(
      login,
      jsonRequest("http://localhost/api/auth/login", "POST", {
        email: "nobody-audit@example.com",
        password: "password123",
      }),
      env,
    );
    expect(unknown.status).toBe(401);
    const unknownBody = await readJson<{ error: string }>(unknown);
    expect(unverifiedBody.error).toBe("Invalid email or password");
    expect(unverifiedBody.error).toBe(unknownBody.error);
  });

  it("login returns 429 when the email attempt window is full", async () => {
    const email = "limited@example.com";
    const key = await authRateBucketKey("login", "email", email);
    await env.DB.prepare(
      `INSERT INTO auth_rate_buckets (bucket_key, window_start, hit_count)
       VALUES (?, ?, ?)`,
    )
      .bind(key, Date.now(), AUTH_LOGIN_EMAIL_MAX)
      .run();

    const res = await callOnRequest(
      login,
      jsonRequest("http://localhost/api/auth/login", "POST", {
        email,
        password: "password123",
      }),
      env,
    );
    expect(res.status).toBe(429);
    expect(await readJson<{ error: string; code?: string }>(res)).toEqual({
      error: "Too many attempts; try again later",
      code: "rate_limited",
    });
  });

  it("sync failure response does not include the internal error", async () => {
    const reg = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        email: "sync-err@example.com",
        password: "password123",
        nickname: "SyncErr",
      }),
      env,
    );
    const cookie = cookieFromSetCookie(reg.headers.get("Set-Cookie"));
    const { onRequestPost: syncPost } = await import("./sync");
    const res = await callOnRequest(
      syncPost,
      new Request("http://localhost/api/sync", {
        method: "POST",
        headers: {
          Cookie: cookie || "",
          "Content-Type": "application/json",
        },
        body: "{",
      }),
      env,
    );
    expect(res.status).toBe(500);
    expect(await readJson<{ error: string }>(res)).toEqual({
      error: "sync failed",
    });
  });

  it("invalid login/register body shape returns 400 without Set-Cookie", async () => {
    const badLogin = await callOnRequest(
      login,
      jsonRequest("http://localhost/api/auth/login", "POST", {
        email: "x@y.z",
      }),
      env,
    );
    expect(badLogin.status).toBe(400);
    expect(badLogin.headers.get("Set-Cookie")).toBeNull();
    const loginBody = await readJson<{ error: string }>(badLogin);
    expect(loginBody.error).toBeTruthy();

    const badRegister = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        password: "password123",
        nickname: "NoEmail",
      }),
      env,
    );
    expect(badRegister.status).toBe(400);
    expect(badRegister.headers.get("Set-Cookie")).toBeNull();
  });

  it("invite mode: second user needs token; create+consume works", async () => {
    const { onRequestGet: registerConfig } = await import(
      "./auth/register-config"
    );
    const { onRequestPost: createRegInvite } = await import(
      "./auth/registration-invites"
    );

    const envInvite = {
      ...env,
      REGISTER_MODE: "invite",
    } as WorkersTestEnv & { REGISTER_MODE: string };

    const first = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        email: "owner@example.com",
        password: "password123",
        nickname: "Owner",
      }),
      envInvite,
    );
    expect(first.status).toBe(200);
    const cookie = cookieFromSetCookie(first.headers.get("Set-Cookie"));

    const cfg = await callOnRequest(
      registerConfig,
      bareRequest("http://localhost/api/auth/register-config"),
      envInvite,
    );
    expect(cfg.status).toBe(200);
    expect(
      (await readJson<{ mode: string; bootstrap_open: boolean }>(cfg))
        .bootstrap_open,
    ).toBe(false);

    const noToken = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        email: "guest@example.com",
        password: "password123",
        nickname: "Guest",
      }),
      envInvite,
    );
    expect(noToken.status).toBe(403);

    const created = await callOnRequest(
      createRegInvite,
      jsonRequest(
        "http://localhost/api/auth/registration-invites",
        "POST",
        {},
        cookie,
      ),
      envInvite,
    );
    expect(created.status).toBe(200);
    const { token } = await readJson<{ token: string }>(created);
    expect(token.length).toBeGreaterThanOrEqual(32);

    const withToken = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        email: "guest@example.com",
        password: "password123",
        nickname: "Guest",
        invite_token: token,
      }),
      envInvite,
    );
    expect(withToken.status).toBe(200);
  });
});

function jsonRequestWithHeaders(
  url: string,
  method: string,
  body: unknown,
  extra: Record<string, string>,
): Request {
  const headers = new Headers({
    "Content-Type": "application/json",
    ...extra,
  });
  return new Request(url, {
    method,
    headers,
    body: JSON.stringify(body),
  });
}

function bearerRequest(url: string, method: string, token: string): Request {
  return new Request(url, {
    method,
    headers: { Authorization: `Bearer ${token}` },
  });
}

describe("Workers API cookie-only web session transport", () => {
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

  it("login ignores X-Fin-Tank-Session: token; me/logout reject Authorization Bearer", async () => {
    const email = "cookie-only@example.com";
    const password = "password123";

    const regRes = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        email,
        password,
        nickname: "CookieOnly",
      }),
      env,
    );
    expect(regRes.status).toBe(200);
    const webCookie = cookieFromSetCookie(regRes.headers.get("Set-Cookie"));
    expect(webCookie).toMatch(/^fin_tank_session=/);
    const rawSessionToken = (webCookie || "").replace(/^fin_tank_session=/, "");

    const loginWithHeader = await callOnRequest(
      login,
      jsonRequestWithHeaders(
        "http://localhost/api/auth/login",
        "POST",
        { email, password },
        { "X-Fin-Tank-Session": "token" },
      ),
      env,
    );
    expect(loginWithHeader.status).toBe(200);
    const loginBody = await readJson<{
      user: { email: string; nickname: string };
      token?: string;
    }>(loginWithHeader);
    expect(loginBody.user.email).toBe(email);
    expect(loginBody.token).toBeUndefined();

    const meBearer = await callOnRequest(
      me,
      bearerRequest("http://localhost/api/auth/me", "GET", rawSessionToken),
      env,
    );
    expect(meBearer.status).toBe(401);

    const logoutBearer = await callOnRequest(
      logout,
      bearerRequest(
        "http://localhost/api/auth/logout",
        "POST",
        rawSessionToken,
      ),
      env,
    );
    expect(logoutBearer.status).toBe(200);

    const meWeb = await callOnRequest(
      me,
      bareRequest("http://localhost/api/auth/me", "GET", webCookie),
      env,
    );
    expect(meWeb.status).toBe(200);
    expect(
      (await readJson<{ user: { email: string } }>(meWeb)).user.email,
    ).toBe(email);
  });

  it("unknown Bearer is 401", async () => {
    const meRes = await callOnRequest(
      me,
      bearerRequest("http://localhost/api/auth/me", "GET", "a".repeat(64)),
      env,
    );
    expect(meRes.status).toBe(401);
  });

  it("disabled and idle-expired sessions are rejected with 401", async () => {
    const regRes = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        email: "session-policy@example.com",
        password: "password123",
        nickname: "Policy",
      }),
      env,
    );
    expect(regRes.status).toBe(200);
    const regBody = await readJson<{ user: { id: string } }>(regRes);
    const cookie = cookieFromSetCookie(regRes.headers.get("Set-Cookie"));

    await env.DB.prepare("UPDATE users SET status = 'disabled' WHERE id = ?")
      .bind(regBody.user.id)
      .run();
    const disabledMe = await callOnRequest(
      me,
      bareRequest("http://localhost/api/auth/me", "GET", cookie),
      env,
    );
    expect(disabledMe.status).toBe(401);

    await env.DB.prepare("UPDATE users SET status = 'active' WHERE id = ?")
      .bind(regBody.user.id)
      .run();
    await env.DB.prepare(
      "UPDATE sessions SET idle_expires_at = ? WHERE user_id = ?",
    )
      .bind(Date.now() - 1_000, regBody.user.id)
      .run();
    const idleMe = await callOnRequest(
      me,
      bareRequest("http://localhost/api/auth/me", "GET", cookie),
      env,
    );
    expect(idleMe.status).toBe(401);
  });

  it("transparently upgrades legacy pbkdf2 hash to scrypt on login", async () => {
    const email = "legacy-pbkdf2@example.com";
    const password = "legacy-password123";
    const salt = new Uint8Array(16).fill(3);
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt, iterations: 10000, hash: "SHA-256" },
      keyMaterial,
      256,
    );
    const hex = (arr: Uint8Array) =>
      [...arr].map((b) => b.toString(16).padStart(2, "0")).join("");
    const legacyHash = `pbkdf2$10000$${hex(salt)}$${hex(new Uint8Array(bits))}`;
    const now = Date.now();
    const userId = newId("user");

    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO users (id, email, nickname, email_verified, status, created_at)
         VALUES (?, ?, 'Legacy', 1, 'active', ?)`,
      ).bind(userId, email, now),
      env.DB.prepare(
        `INSERT INTO user_password_credentials (user_id, password_hash, updated_at)
         VALUES (?, ?, ?)`,
      ).bind(userId, legacyHash, now),
    ]);

    const res = await callOnRequest(
      login,
      jsonRequest("http://localhost/api/auth/login", "POST", {
        email,
        password,
      }),
      env,
    );
    expect(res.status).toBe(200);

    const cred = await env.DB.prepare(
      "SELECT password_hash FROM user_password_credentials WHERE user_id = ? LIMIT 1",
    )
      .bind(userId)
      .first<{ password_hash: string }>();
    expect(cred?.password_hash.startsWith("scrypt$16384$8$1$")).toBe(true);
  });

  it("passwordless account cannot issue or use password reset tokens", async () => {
    const { onRequestPost: forgotPassword } = await import(
      "./auth/forgot-password"
    );
    const { onRequestPost: resetPassword } = await import(
      "./auth/reset-password"
    );
    const email = "passwordless@example.com";
    const userId = newId("user");
    const now = Date.now();

    await env.DB.prepare(
      `INSERT INTO users (id, email, nickname, email_verified, status, created_at)
       VALUES (?, ?, 'NoPwd', 1, 'active', ?)`,
    )
      .bind(userId, email, now)
      .run();

    const forgotRes = await callOnRequest(
      forgotPassword,
      jsonRequest("http://localhost/api/auth/forgot-password", "POST", {
        email,
      }),
      env,
    );
    expect(forgotRes.status).toBe(200);

    const countRow = await env.DB.prepare(
      "SELECT COUNT(*) AS c FROM password_reset_tokens WHERE user_id = ?",
    )
      .bind(userId)
      .first<{ c: number }>();
    expect(Number(countRow?.c ?? 0)).toBe(0);

    const plain = "cd".repeat(32);
    await env.DB.prepare(
      `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, used_at, created_at)
       VALUES (?, ?, ?, ?, NULL, ?)`,
    )
      .bind(newId("pwr"), userId, await hashToken(plain), now + 60_000, now)
      .run();

    const resetRes = await callOnRequest(
      resetPassword,
      jsonRequest("http://localhost/api/auth/reset-password", "POST", {
        token: plain,
        password: "new-password123",
      }),
      env,
    );
    expect(resetRes.status).toBe(400);
  });
});

describe("Workers API password change / reset", () => {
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

  async function registerUser(email: string, password: string) {
    const res = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        email,
        password,
        nickname: "Pwd",
      }),
      env,
    );
    expect(res.status).toBe(200);
    const body = await readJson<{ user: { id: string } }>(res);
    const cookie = cookieFromSetCookie(res.headers.get("Set-Cookie"));
    return { userId: body.user.id, cookie };
  }

  it("change-password rejects wrong current; accepts good current and keeps this session", async () => {
    const { onRequestPost: changePassword } = await import(
      "./auth/change-password"
    );
    const email = "change-pwd@example.com";
    const { cookie } = await registerUser(email, "password123");

    const wrong = await callOnRequest(
      changePassword,
      jsonRequest(
        "http://localhost/api/auth/change-password",
        "POST",
        { current_password: "nope-nope", new_password: "password456" },
        cookie,
      ),
      env,
    );
    expect(wrong.status).toBe(401);

    const ok = await callOnRequest(
      changePassword,
      jsonRequest(
        "http://localhost/api/auth/change-password",
        "POST",
        { current_password: "password123", new_password: "password456" },
        cookie,
      ),
      env,
    );
    expect(ok.status).toBe(200);

    const stillMe = await callOnRequest(
      me,
      bareRequest("http://localhost/api/auth/me", "GET", cookie),
      env,
    );
    expect(stillMe.status).toBe(200);

    const oldLogin = await callOnRequest(
      login,
      jsonRequest("http://localhost/api/auth/login", "POST", {
        email,
        password: "password123",
      }),
      env,
    );
    expect(oldLogin.status).toBe(401);

    const newLogin = await callOnRequest(
      login,
      jsonRequest("http://localhost/api/auth/login", "POST", {
        email,
        password: "password456",
      }),
      env,
    );
    expect(newLogin.status).toBe(200);
  });

  it("forgot-password always 200; reset token works once; unknown email same copy", async () => {
    const { onRequestPost: forgotPassword } = await import(
      "./auth/forgot-password"
    );
    const { onRequestPost: resetPassword } = await import(
      "./auth/reset-password"
    );
    const email = "reset-pwd@example.com";
    const { userId } = await registerUser(email, "password123");

    const unknown = await callOnRequest(
      forgotPassword,
      jsonRequest("http://localhost/api/auth/forgot-password", "POST", {
        email: "nobody@example.com",
      }),
      env,
    );
    expect(unknown.status).toBe(200);
    const unknownBody = await readJson<{ ok: boolean; message: string }>(
      unknown,
    );

    const known = await callOnRequest(
      forgotPassword,
      jsonRequest("http://localhost/api/auth/forgot-password", "POST", {
        email,
      }),
      env,
    );
    expect(known.status).toBe(200);
    const knownBody = await readJson<{ ok: boolean; message: string }>(known);
    expect(knownBody.message).toBe(unknownBody.message);

    const plain = "ab".repeat(32);
    const tokenHash = await hashToken(plain);
    await env.DB.prepare(
      `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, used_at, created_at)
       VALUES (?, ?, ?, ?, NULL, ?)`,
    )
      .bind(
        newId("pwr"),
        userId,
        tokenHash,
        Date.now() + 60 * 60 * 1000,
        Date.now(),
      )
      .run();

    const reset = await callOnRequest(
      resetPassword,
      jsonRequest("http://localhost/api/auth/reset-password", "POST", {
        token: plain,
        password: "password789",
      }),
      env,
    );
    expect(reset.status).toBe(200);

    const reuse = await callOnRequest(
      resetPassword,
      jsonRequest("http://localhost/api/auth/reset-password", "POST", {
        token: plain,
        password: "password000",
      }),
      env,
    );
    expect(reuse.status).toBe(400);

    const oldLogin = await callOnRequest(
      login,
      jsonRequest("http://localhost/api/auth/login", "POST", {
        email,
        password: "password123",
      }),
      env,
    );
    expect(oldLogin.status).toBe(401);

    const newLogin = await callOnRequest(
      login,
      jsonRequest("http://localhost/api/auth/login", "POST", {
        email,
        password: "password789",
      }),
      env,
    );
    expect(newLogin.status).toBe(200);
  });
});

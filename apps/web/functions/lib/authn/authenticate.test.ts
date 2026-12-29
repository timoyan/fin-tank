import { describe, expect, it } from "vitest";
import { authenticate } from "./authenticate";
import {
  extractDeviceSummary,
  hashToken,
  issueSession,
  SESSION_ABSOLUTE_MS,
  SESSION_COOKIE,
  SESSION_IDLE_MS,
  SESSION_TOUCH_INTERVAL_MS,
} from "./session";

type UserRow = {
  id: string;
  email: string;
  nickname: string;
  email_verified: number;
  status: string;
};

type SessionRow = {
  id: string;
  user_id: string;
  token_hash: string;
  authenticated_at: number;
  last_seen_at: number;
  idle_expires_at: number;
  expires_at: number;
  device_summary: string;
  created_at: number;
};

function createFakeDb(seedUsers: UserRow[]) {
  const users = new Map(seedUsers.map((u) => [u.id, { ...u }]));
  const sessions = new Map<string, SessionRow>();

  const db = {
    prepare(sql: string) {
      let args: unknown[] = [];
      const stmt = {
        bind(...next: unknown[]) {
          args = next;
          return stmt;
        },
        async first<T>(): Promise<T | null> {
          if (sql.includes("FROM users") && !sql.includes("JOIN users")) {
            const u = users.get(String(args[0]));
            return (u ? { ...u } : null) as T | null;
          }
          if (sql.includes("FROM sessions s") && sql.includes("JOIN users u")) {
            const tokenHash = String(args[0]);
            const s = [...sessions.values()].find(
              (row) => row.token_hash === tokenHash,
            );
            if (!s) return null;
            const u = users.get(s.user_id);
            if (!u) return null;
            return {
              session_id: s.id,
              authenticated_at: s.authenticated_at,
              last_seen_at: s.last_seen_at,
              idle_expires_at: s.idle_expires_at,
              expires_at: s.expires_at,
              user_id: u.id,
              email: u.email,
              nickname: u.nickname,
              email_verified: u.email_verified,
              status: u.status,
            } as T;
          }
          return null;
        },
        async run() {
          if (sql.includes("INSERT INTO sessions")) {
            const [
              id,
              user_id,
              token_hash,
              authenticated_at,
              last_seen_at,
              idle_expires_at,
              expires_at,
              device_summary,
              created_at,
            ] = args;
            sessions.set(String(id), {
              id: String(id),
              user_id: String(user_id),
              token_hash: String(token_hash),
              authenticated_at: Number(authenticated_at),
              last_seen_at: Number(last_seen_at),
              idle_expires_at: Number(idle_expires_at),
              expires_at: Number(expires_at),
              device_summary: String(device_summary),
              created_at: Number(created_at),
            });
            return { meta: { changes: 1 } };
          }
          if (sql.includes("DELETE FROM sessions WHERE token_hash = ?")) {
            const tokenHash = String(args[0]);
            let changes = 0;
            for (const [id, s] of sessions.entries()) {
              if (s.token_hash === tokenHash) {
                sessions.delete(id);
                changes++;
              }
            }
            return { meta: { changes } };
          }
          if (sql.includes("UPDATE sessions") && sql.includes("last_seen_at")) {
            const [lastSeenAt, idleExpiresAt, sessionId] = args;
            const s = sessions.get(String(sessionId));
            if (!s) return { meta: { changes: 0 } };
            s.last_seen_at = Number(lastSeenAt);
            s.idle_expires_at = Number(idleExpiresAt);
            return { meta: { changes: 1 } };
          }
          return { meta: { changes: 0 } };
        },
      };
      return stmt;
    },
  } as unknown as D1Database;

  return { db, users, sessions };
}

describe("authn/session & authenticate", () => {
  it("extracts and sanitizes device summary from User-Agent", () => {
    expect(extractDeviceSummary(new Request("http://localhost/"))).toBe("");
    const longUa = "Mozilla/5.0\u0007\n\t".repeat(20);
    const fakeReq = {
      headers: {
        get: (name: string) => (name === "User-Agent" ? longUa : null),
      },
    } as unknown as Request;
    const summary = extractDeviceSummary(fakeReq);
    expect(summary.length).toBeLessThanOrEqual(120);
    expect(
      [...summary].some((ch) => {
        const code = ch.charCodeAt(0);
        return code < 0x20 || code === 0x7f;
      }),
    ).toBe(false);
  });

  it("issueSession rejects disabled and unverified accounts", async () => {
    const { db } = createFakeDb([
      {
        id: "u_disabled",
        email: "d@example.com",
        nickname: "Disabled",
        email_verified: 1,
        status: "disabled",
      },
      {
        id: "u_unverified",
        email: "u@example.com",
        nickname: "Unverified",
        email_verified: 0,
        status: "active",
      },
    ]);
    const req = new Request("https://example.com/api/auth/login");

    expect(await issueSession(db, "missing", req)).toEqual({
      ok: false,
      reason: "account_ineligible",
    });
    expect(await issueSession(db, "u_disabled", req)).toEqual({
      ok: false,
      reason: "account_ineligible",
    });
    expect(await issueSession(db, "u_unverified", req)).toEqual({
      ok: false,
      reason: "account_ineligible",
    });
  });

  it("authenticate returns UserSessionPrincipal and ignores Authorization Bearer", async () => {
    const { db, sessions } = createFakeDb([
      {
        id: "u_1",
        email: "a@example.com",
        nickname: "Alice",
        email_verified: 1,
        status: "active",
      },
    ]);
    const loginReq = new Request("https://example.com/api/auth/login", {
      headers: { "User-Agent": "TestBrowser/1.0" },
    });
    const issued = await issueSession(db, "u_1", loginReq);
    expect(issued.ok).toBe(true);
    if (!issued.ok) return;

    const bearerReq = new Request("https://example.com/api/auth/me", {
      headers: { Authorization: `Bearer ${issued.token}` },
    });
    const bearerRes = await authenticate(bearerReq, { DB: db });
    expect(bearerRes).toBeInstanceOf(Response);
    expect((bearerRes as Response).status).toBe(401);

    const cookieReq = new Request("https://example.com/api/auth/me", {
      headers: { Cookie: `${SESSION_COOKIE}=${issued.token}` },
    });
    const principal = await authenticate(cookieReq, { DB: db });
    expect(principal).not.toBeInstanceOf(Response);
    if (principal instanceof Response) return;
    expect(principal.kind).toBe("user_session");
    expect(principal.userId).toBe("u_1");
    expect(principal.sessionId).toBe(issued.sessionId);

    const stored = sessions.get(issued.sessionId);
    expect(stored?.device_summary).toBe("TestBrowser/1.0");
  });

  it("authenticate enforces active status and email_verified=1 on every request", async () => {
    const { db, users } = createFakeDb([
      {
        id: "u_1",
        email: "a@example.com",
        nickname: "Alice",
        email_verified: 1,
        status: "active",
      },
    ]);
    const issued = await issueSession(
      db,
      "u_1",
      new Request("https://example.com/api/auth/login"),
    );
    if (!issued.ok) throw new Error("expected ok");

    const req = new Request("https://example.com/api/auth/me", {
      headers: { Cookie: `${SESSION_COOKIE}=${issued.token}` },
    });

    const user = users.get("u_1");
    if (!user) throw new Error("missing seeded user");
    user.status = "disabled";
    const disabledRes = await authenticate(req, { DB: db });
    expect(disabledRes).toBeInstanceOf(Response);
    expect((disabledRes as Response).status).toBe(401);

    user.status = "active";
    user.email_verified = 0;
    const unverifiedRes = await authenticate(req, { DB: db });
    expect(unverifiedRes).toBeInstanceOf(Response);
    expect((unverifiedRes as Response).status).toBe(401);
  });

  it("throttles last_seen_at refresh to 5 minutes and caps idle_expires_at at expires_at", async () => {
    const now = Date.now();
    const { db, sessions } = createFakeDb([
      {
        id: "u_1",
        email: "a@example.com",
        nickname: "Alice",
        email_verified: 1,
        status: "active",
      },
    ]);
    const issued = await issueSession(
      db,
      "u_1",
      new Request("https://example.com/api/auth/login"),
      { now },
    );
    if (!issued.ok) throw new Error("expected ok");

    const req = new Request("https://example.com/api/auth/me", {
      headers: { Cookie: `${SESSION_COOKIE}=${issued.token}` },
    });

    // Within 5-minute window: no refresh
    const row = sessions.get(issued.sessionId);
    if (!row) throw new Error("missing session");
    const originalLastSeen = row.last_seen_at;
    row.last_seen_at = now - 60_000;
    const untouched = await authenticate(req, { DB: db });
    expect(untouched).not.toBeInstanceOf(Response);
    expect(row.last_seen_at).toBe(now - 60_000);

    // Outside 5-minute window: refreshes and caps at expires_at
    row.last_seen_at = now - SESSION_TOUCH_INTERVAL_MS - 1_000;
    row.expires_at = now + 60_000;
    const touched = await authenticate(req, { DB: db });
    expect(touched).not.toBeInstanceOf(Response);
    expect(row.last_seen_at).toBeGreaterThanOrEqual(originalLastSeen);
    expect(row.idle_expires_at).toBe(row.expires_at);
  });

  it("deletes idle-expired and absolute-expired sessions and returns 401", async () => {
    const now = Date.now();
    const { db, sessions } = createFakeDb([
      {
        id: "u_1",
        email: "a@example.com",
        nickname: "Alice",
        email_verified: 1,
        status: "active",
      },
    ]);

    const s1 = await issueSession(
      db,
      "u_1",
      new Request("https://example.com/api/auth/login"),
      { now },
    );
    if (!s1.ok) throw new Error("expected ok");
    const row1 = sessions.get(s1.sessionId);
    if (!row1) throw new Error("missing session s1");
    row1.idle_expires_at = now - 1;
    const idleRes = await authenticate(
      new Request("https://example.com/api/auth/me", {
        headers: { Cookie: `${SESSION_COOKIE}=${s1.token}` },
      }),
      { DB: db },
    );
    expect(idleRes).toBeInstanceOf(Response);
    expect((idleRes as Response).status).toBe(401);
    expect(sessions.has(s1.sessionId)).toBe(false);

    const s2 = await issueSession(
      db,
      "u_1",
      new Request("https://example.com/api/auth/login"),
      { now },
    );
    if (!s2.ok) throw new Error("expected ok");
    const row2 = sessions.get(s2.sessionId);
    if (!row2) throw new Error("missing session s2");
    expect(row2.expires_at - now).toBe(SESSION_ABSOLUTE_MS);
    expect(row2.idle_expires_at - now).toBe(SESSION_IDLE_MS);
    row2.expires_at = now - 1;
    row2.token_hash = await hashToken(s2.token);
    const absRes = await authenticate(
      new Request("https://example.com/api/auth/me", {
        headers: { Cookie: `${SESSION_COOKIE}=${s2.token}` },
      }),
      { DB: db },
    );
    expect(absRes).toBeInstanceOf(Response);
    expect((absRes as Response).status).toBe(401);
    expect(sessions.has(s2.sessionId)).toBe(false);
  });
});

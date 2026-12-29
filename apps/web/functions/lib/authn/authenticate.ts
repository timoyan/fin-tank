/**
 * Cookie-only request authentication for web/business endpoints (151-authn-identity).
 * Enforces session existence, absolute & idle expiry, active & verified user status,
 * and write-throttled activity refresh.
 */

import {
  hashToken,
  SESSION_IDLE_MS,
  SESSION_TOUCH_INTERVAL_MS,
  sessionTokenFromCookie,
} from "./session";
import type { AuthEnv, UserSessionPrincipal } from "./types";

function jsonError(message: string, status: number, code?: string): Response {
  return new Response(
    JSON.stringify(code ? { error: message, code } : { error: message }),
    {
      status,
      headers: { "Content-Type": "application/json" },
    },
  );
}

export async function authenticate(
  request: Request,
  env: AuthEnv,
): Promise<UserSessionPrincipal | Response> {
  const token = sessionTokenFromCookie(request);
  if (!token) return jsonError("Unauthorized", 401, "unauthorized");

  const tokenHash = await hashToken(token);
  const now = Date.now();
  const row = await env.DB.prepare(
    `SELECT
       s.id AS session_id,
       s.authenticated_at AS authenticated_at,
       s.last_seen_at AS last_seen_at,
       s.idle_expires_at AS idle_expires_at,
       s.expires_at AS expires_at,
       u.id AS user_id,
       u.email AS email,
       u.nickname AS nickname,
       u.email_verified AS email_verified,
       u.status AS status
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?
     LIMIT 1`,
  )
    .bind(tokenHash)
    .first<{
      session_id: string;
      authenticated_at: number;
      last_seen_at: number;
      idle_expires_at: number;
      expires_at: number;
      user_id: string;
      email: string;
      nickname: string | null;
      email_verified: number;
      status: string;
    }>();

  if (!row) return jsonError("Unauthorized", 401, "unauthorized");

  if (row.expires_at < now || row.idle_expires_at < now) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?")
      .bind(tokenHash)
      .run();
    return jsonError("Session expired", 401, "unauthorized");
  }

  if (row.status !== "active" || row.email_verified !== 1) {
    return jsonError("Unauthorized", 401, "unauthorized");
  }

  if (now - row.last_seen_at >= SESSION_TOUCH_INTERVAL_MS) {
    const nextIdleExpiresAt = Math.min(row.expires_at, now + SESSION_IDLE_MS);
    await env.DB.prepare(
      `UPDATE sessions
       SET last_seen_at = ?, idle_expires_at = ?
       WHERE id = ?`,
    )
      .bind(now, nextIdleExpiresAt, row.session_id)
      .run();
  }

  return {
    kind: "user_session",
    userId: row.user_id,
    email: row.email,
    nickname:
      (row.nickname || "").trim() || row.email.split("@")[0] || "使用者",
    sessionId: row.session_id,
    authenticatedAt: row.authenticated_at,
  };
}

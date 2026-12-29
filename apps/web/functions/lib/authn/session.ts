/**
 * Session issuance, cookie parsing/formatting, and revocation (151-authn-identity).
 * Web sessions are cookie-only (`fin_tank_session`).
 */

import { bytesToHex } from "./password";
import type { IssueSessionOptions, IssueSessionResult } from "./types";

export const SESSION_COOKIE = "fin_tank_session";
export const SESSION_ABSOLUTE_MS = 30 * 24 * 60 * 60 * 1000;
export const SESSION_IDLE_MS = 14 * 24 * 60 * 60 * 1000;
export const SESSION_TOUCH_INTERVAL_MS = 5 * 60 * 1000;

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

export async function hashToken(token: string): Promise<string> {
  const bits = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return bytesToHex(bits);
}

export function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get("Cookie") || "";
  const out: Record<string, string> = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (!k) continue;
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

/** Reads `fin_tank_session` from Cookie header only (never Authorization Bearer). */
export function sessionTokenFromCookie(request: Request): string | null {
  const cookies = parseCookies(request);
  const cookieToken = cookies[SESSION_COOKIE];
  return cookieToken ? cookieToken : null;
}

export function sessionCookieHeader(
  token: string,
  maxAgeSec: number,
  secure: boolean,
): string {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSec}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function clearSessionCookieHeader(secure: boolean): string {
  const parts = [
    `${SESSION_COOKIE}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function isHttps(request: Request): boolean {
  const url = new URL(request.url);
  if (url.protocol === "https:") return true;
  const proto = request.headers.get("X-Forwarded-Proto");
  return proto === "https";
}

/**
 * Produces a short sanitized device summary from the User-Agent header.
 * Returns "" when absent. Capped at 120 characters with control chars stripped.
 */
export function extractDeviceSummary(request: Request): string {
  const raw = request.headers.get("User-Agent");
  if (!raw) return "";
  // Strip ASCII control characters and collapse whitespace.
  let cleaned = "";
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    cleaned += code < 0x20 || code === 0x7f ? " " : raw[i];
  }
  return cleaned.replace(/\s+/g, " ").trim().slice(0, 120);
}

/**
 * Single session issuance entry point for all interactive sign-in methods.
 * Enforces `users.status === 'active'` and `users.email_verified === 1`.
 */
export async function issueSession(
  db: D1Database,
  userId: string,
  request: Request,
  options?: IssueSessionOptions,
): Promise<IssueSessionResult> {
  const userRow = await db
    .prepare(
      `SELECT id, email, nickname, email_verified, status
       FROM users
       WHERE id = ?
       LIMIT 1`,
    )
    .bind(userId)
    .first<{
      id: string;
      email: string;
      nickname: string | null;
      email_verified: number;
      status: string;
    }>();

  if (userRow?.status !== "active" || userRow.email_verified !== 1) {
    return { ok: false, reason: "account_ineligible" };
  }

  const now = options?.now ?? Date.now();
  const authenticatedAt = options?.authenticatedAt ?? now;
  const expiresAt = now + SESSION_ABSOLUTE_MS;
  const idleExpiresAt = Math.min(expiresAt, now + SESSION_IDLE_MS);
  const deviceSummary = extractDeviceSummary(request);

  const token = bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await hashToken(token);
  const sessionId = newId("sess");

  await db
    .prepare(
      `INSERT INTO sessions (
        id, user_id, token_hash, authenticated_at, last_seen_at,
        idle_expires_at, expires_at, device_summary, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      sessionId,
      userRow.id,
      tokenHash,
      authenticatedAt,
      now,
      idleExpiresAt,
      expiresAt,
      deviceSummary,
      now,
    )
    .run();

  const nickname =
    (userRow.nickname || "").trim() || userRow.email.split("@")[0] || "使用者";

  return {
    ok: true,
    sessionId,
    token,
    setCookie: sessionCookieHeader(
      token,
      Math.floor((expiresAt - now) / 1000),
      isHttps(request),
    ),
    user: {
      id: userRow.id,
      email: userRow.email,
      nickname,
    },
    authenticatedAt,
  };
}

export async function destroyOtherSessions(
  db: D1Database,
  userId: string,
  keepPlainToken: string,
): Promise<void> {
  const keepHash = await hashToken(keepPlainToken);
  await db
    .prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?")
    .bind(userId, keepHash)
    .run();
}

export async function destroyAllSessions(
  db: D1Database,
  userId: string,
): Promise<void> {
  await db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId).run();
}

export async function destroySession(
  db: D1Database,
  request: Request,
): Promise<void> {
  const token = sessionTokenFromCookie(request);
  if (!token) return;
  const tokenHash = await hashToken(token);
  await db
    .prepare("DELETE FROM sessions WHERE token_hash = ?")
    .bind(tokenHash)
    .run();
}

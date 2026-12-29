import { hashToken, newId } from "#fn/auth";
import { passwordResetEmailTemplate } from "#fn/emailTemplates";
import { DEFAULT_LOCALE, type SupportedLocale } from "#fn/locale";

export const RESET_TTL_MS = 60 * 60 * 1000;
export const RESET_MAX_UNUSED_PER_HOUR = 3;
export const FORGOT_OK_MESSAGE =
  "If that email has an account, we sent a reset link.";
export const RESET_INVALID_MESSAGE = "Reset link is invalid or expired";

export type PasswordResetEnv = {
  DB: D1Database;
  MAIL_WORKER_URL?: string;
  MAIL_SEND_SECRET?: string;
  PUBLIC_APP_ORIGIN?: string;
};

function randomTokenHex(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function issuePasswordReset(
  db: D1Database,
  userId: string,
): Promise<string | null> {
  const now = Date.now();
  const hourAgo = now - 60 * 60 * 1000;
  const countRow = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM password_reset_tokens
       WHERE user_id = ? AND used_at IS NULL AND created_at > ?`,
    )
    .bind(userId, hourAgo)
    .first<{ n: number }>();
  if ((countRow?.n ?? 0) >= RESET_MAX_UNUSED_PER_HOUR) return null;

  const token = randomTokenHex();
  const tokenHash = await hashToken(token);
  await db
    .prepare(
      `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, used_at, created_at)
       VALUES (?, ?, ?, ?, NULL, ?)`,
    )
    .bind(newId("pwr"), userId, tokenHash, now + RESET_TTL_MS, now)
    .run();
  return token;
}

export async function lookupPasswordReset(
  db: D1Database,
  plaintext: string,
): Promise<{ ok: true; userId: string; tokenHash: string } | { ok: false }> {
  const token = plaintext.trim();
  if (!token) return { ok: false };
  const tokenHash = await hashToken(token);
  const now = Date.now();
  const row = await db
    .prepare(
      `SELECT user_id AS userId, expires_at AS expiresAt, used_at AS usedAt
       FROM password_reset_tokens WHERE token_hash = ? LIMIT 1`,
    )
    .bind(tokenHash)
    .first<{ userId: string; expiresAt: number; usedAt: number | null }>();
  if (!row || row.usedAt != null || row.expiresAt < now) return { ok: false };
  return { ok: true, userId: row.userId, tokenHash };
}

export async function markPasswordResetUsed(
  db: D1Database,
  tokenHash: string,
): Promise<boolean> {
  const now = Date.now();
  const updated = await db
    .prepare(
      `UPDATE password_reset_tokens SET used_at = ?
       WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?`,
    )
    .bind(now, tokenHash, now)
    .run();
  return Boolean(updated.meta.changes);
}

export function resetLinkForRequest(
  request: Request,
  token: string,
  publicOrigin?: string,
): string {
  const configured = (publicOrigin || "").trim().replace(/\/+$/, "");
  const origin = configured || new URL(request.url).origin;
  return `${origin}/reset-password?token=${encodeURIComponent(token)}`;
}

export async function sendPasswordResetEmail(
  env: PasswordResetEnv,
  to: string,
  link: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
): Promise<void> {
  const base = (env.MAIL_WORKER_URL || "").trim().replace(/\/+$/, "");
  const secret = (env.MAIL_SEND_SECRET || "").trim();
  if (!base || !secret) return;

  const { subject, text, html } = passwordResetEmailTemplate(link, locale);
  try {
    const res = await fetch(`${base}/send`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        purpose: "password_reset",
        to,
        subject,
        text,
        html,
      }),
    });
    if (!res.ok) {
      console.error("password reset mail failed", res.status, await res.text());
    }
  } catch (err) {
    console.error("password reset mail failed", err);
  }
}

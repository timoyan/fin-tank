import { hashToken, newId } from "#fn/auth";

export const VERIFY_TTL_MS = 60 * 60 * 1000;
export const VERIFY_MAX_UNUSED_PER_HOUR = 3;

export type EmailVerificationEnv = {
  DB: D1Database;
  MAIL_WORKER_URL?: string;
  MAIL_SEND_SECRET?: string;
  PUBLIC_APP_ORIGIN?: string;
};

function randomTokenHex(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function issueVerificationToken(
  db: D1Database,
  userId: string,
): Promise<string | null> {
  const now = Date.now();
  const hourAgo = now - 60 * 60 * 1000;

  // Throttle new tokens
  const countRow = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM email_verification_tokens
       WHERE user_id = ? AND used_at IS NULL AND created_at > ?`,
    )
    .bind(userId, hourAgo)
    .first<{ n: number }>();
  if ((countRow?.n ?? 0) >= VERIFY_MAX_UNUSED_PER_HOUR) return null;

  // Invalidate any existing unused tokens for this user
  await db
    .prepare(
      `UPDATE email_verification_tokens SET used_at = ?
       WHERE user_id = ? AND used_at IS NULL`,
    )
    .bind(now, userId)
    .run();

  const token = randomTokenHex();
  const tokenHash = await hashToken(token);
  await db
    .prepare(
      `INSERT INTO email_verification_tokens (id, user_id, token_hash, expires_at, used_at, created_at)
       VALUES (?, ?, ?, ?, NULL, ?)`,
    )
    .bind(newId("emv"), userId, tokenHash, now + VERIFY_TTL_MS, now)
    .run();
  return token;
}

export async function lookupVerificationToken(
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
       FROM email_verification_tokens WHERE token_hash = ? LIMIT 1`,
    )
    .bind(tokenHash)
    .first<{ userId: string; expiresAt: number; usedAt: number | null }>();
  if (!row || row.usedAt != null || row.expiresAt < now) return { ok: false };
  return { ok: true, userId: row.userId, tokenHash };
}

export async function markVerificationTokenUsedAndVerify(
  db: D1Database,
  tokenHash: string,
  userId: string,
): Promise<boolean> {
  const now = Date.now();

  // Use a batch to update both the token and the user
  const updates = await db.batch([
    db
      .prepare(
        `UPDATE email_verification_tokens SET used_at = ?
       WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?`,
      )
      .bind(now, tokenHash, now),
    db.prepare("UPDATE users SET email_verified = 1 WHERE id = ?").bind(userId),
  ]);

  return Boolean(updates[0].meta.changes);
}

export function verifyLinkForRequest(
  request: Request,
  token: string,
  publicOrigin?: string,
): string {
  const configured = (publicOrigin || "").trim().replace(/\/+$/, "");
  const origin = configured || new URL(request.url).origin;
  return `${origin}/verify-email?token=${encodeURIComponent(token)}`;
}

export async function sendVerificationEmail(
  env: EmailVerificationEnv,
  to: string,
  link: string,
): Promise<void> {
  const base = (env.MAIL_WORKER_URL || "").trim().replace(/\/+$/, "");
  const secret = (env.MAIL_SEND_SECRET || "").trim();
  if (!base || !secret) return;

  const text = `請在一小時內開啟此連結以驗證您的 Fin Tank 帳號：\n${link}\n\n若你沒有註冊，請忽略此信。`;
  const html = `<p>請在一小時內開啟此連結以驗證您的 Fin Tank 帳號：</p><p><a href="${link}">${link}</a></p><p>若你沒有註冊，請忽略此信。</p>`;
  try {
    const res = await fetch(`${base}/send`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        purpose: "registration",
        to,
        subject: "Fin Tank 信箱驗證",
        text,
        html,
      }),
    });
    if (!res.ok) {
      console.error(
        "email verification mail failed",
        res.status,
        await res.text(),
      );
    }
  } catch (err) {
    console.error("email verification mail failed", err);
  }
}

export async function sendAccountExistsEmail(
  env: EmailVerificationEnv,
  to: string,
  publicOrigin?: string,
): Promise<void> {
  const base = (env.MAIL_WORKER_URL || "").trim().replace(/\/+$/, "");
  const secret = (env.MAIL_SEND_SECRET || "").trim();
  if (!base || !secret) return;

  const configured = (publicOrigin || "").trim().replace(/\/+$/, "");
  const loginLink = `${configured || "https://fin-tank.com"}/login`;

  const text = `Someone (hopefully you) just tried to register a Fin Tank account with this email address.\n\nHowever, this email is already registered.\n\nYou can log in here: ${loginLink}\n\nIf you forgot your password, you can reset it from the login page.`;
  const html = `<p>Someone (hopefully you) just tried to register a Fin Tank account with this email address.</p><p>However, this email is already registered.</p><p>You can log in here: <a href="${loginLink}">${loginLink}</a></p><p>If you forgot your password, you can reset it from the login page.</p>`;

  try {
    const res = await fetch(`${base}/send`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        purpose: "registration", // Reuse purpose since we just want to deliver it
        to,
        subject: "Fin Tank Account Notice",
        text,
        html,
      }),
    });
    if (!res.ok) {
      console.error("account exists mail failed", res.status, await res.text());
    }
  } catch (err) {
    console.error("account exists mail failed", err);
  }
}

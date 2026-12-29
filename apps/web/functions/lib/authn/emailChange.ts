/**
 * Email change verification token issuance and mail delivery (153-authn-session-ops).
 */

import { bytesToHex } from "./password";
import { hashToken, newId } from "./session";

export const EMAIL_CHANGE_TTL_MS = 60 * 60 * 1000;

export type EmailChangeEnv = {
  DB: D1Database;
  MAIL_WORKER_URL?: string;
  MAIL_SEND_SECRET?: string;
  PUBLIC_APP_ORIGIN?: string;
};

function randomTokenHex(): string {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
}

export async function issueEmailChangeToken(
  db: D1Database,
  userId: string,
  newEmail: string,
  now = Date.now(),
): Promise<string> {
  // Invalidate any prior unused tokens for this user.
  await db
    .prepare(
      `DELETE FROM email_change_tokens
       WHERE user_id = ? AND used_at IS NULL`,
    )
    .bind(userId)
    .run();

  const token = randomTokenHex();
  const tokenHash = await hashToken(token);
  await db
    .prepare(
      `INSERT INTO email_change_tokens (
        id, user_id, new_email, token_hash, expires_at, used_at, created_at
      ) VALUES (?, ?, ?, ?, ?, NULL, ?)`,
    )
    .bind(
      newId("emc"),
      userId,
      newEmail,
      tokenHash,
      now + EMAIL_CHANGE_TTL_MS,
      now,
    )
    .run();

  return token;
}

export function emailChangeLinkForRequest(
  request: Request,
  token: string,
  publicOrigin?: string,
): string {
  const configured = (publicOrigin || "").trim().replace(/\/+$/, "");
  const origin = configured || new URL(request.url).origin;
  return `${origin}/?emailChangeToken=${encodeURIComponent(token)}`;
}

export async function sendEmailChangeVerificationEmail(
  env: EmailChangeEnv,
  to: string,
  link: string,
): Promise<{ sent: boolean; previewLink?: string }> {
  const base = (env.MAIL_WORKER_URL || "").trim().replace(/\/+$/, "");
  const secret = (env.MAIL_SEND_SECRET || "").trim();
  if (!base || !secret) {
    return { sent: false, previewLink: link };
  }

  const text = `請在一小時內開啟此連結以確認變更您的 Fin Tank 帳號信箱：\n${link}\n\n若您未申請變更信箱，請忽略此信。`;
  const html = `<p>請在一小時內開啟此連結以確認變更您的 Fin Tank 帳號信箱：</p><p><a href="${link}">${link}</a></p><p>若您未申請變更信箱，請忽略此信。</p>`;

  try {
    const res = await fetch(`${base}/send`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        purpose: "email_change",
        to,
        subject: "Fin Tank 信箱變更確認",
        text,
        html,
      }),
    });
    if (!res.ok) {
      console.error("email change mail failed", res.status, await res.text());
      return { sent: false };
    }
    return { sent: true };
  } catch (err) {
    console.error("email change mail failed", err);
    return { sent: false };
  }
}

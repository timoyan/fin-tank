/**
 * Browser-bound single-use `oidc_pending_links` management (152-authn-oidc).
 * Supports both:
 *  - `collision`: verified-account email hit during unauthenticated OIDC sign-in
 *  - `email_mismatch`: Settings link where IdP verified email differs from users.email
 */

import { bytesToHex } from "../password";
import {
  destroyOtherSessions,
  hashToken,
  newId,
  parseCookies,
} from "../session";

export const OIDC_PENDING_COOKIE = "fin_tank_oidc_pending";
export const OIDC_PENDING_TTL_MS = 10 * 60 * 1000;

export type OidcPendingLinkKind = "collision" | "email_mismatch";

export type OidcPendingLinkRow = {
  id: string;
  cookie_token_hash: string;
  kind: OidcPendingLinkKind;
  target_user_id: string;
  provider: string;
  issuer: string;
  subject: string;
  email_snapshot: string;
  expires_at: number;
  consumed_at: number | null;
  created_at: number;
};

export function oidcPendingCookieHeader(
  cookieToken: string,
  secure: boolean,
): string {
  const maxAgeSec = Math.floor(OIDC_PENDING_TTL_MS / 1000);
  const parts = [
    `${OIDC_PENDING_COOKIE}=${encodeURIComponent(cookieToken)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSec}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function clearOidcPendingCookieHeader(secure: boolean): string {
  const parts = [
    `${OIDC_PENDING_COOKIE}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function oidcPendingTokenFromCookie(request: Request): string | null {
  const cookies = parseCookies(request);
  const token = cookies[OIDC_PENDING_COOKIE];
  return token ? token : null;
}

export async function createOidcPendingLink(
  db: D1Database,
  input: {
    kind: OidcPendingLinkKind;
    targetUserId: string;
    provider: string;
    issuer: string;
    subject: string;
    emailSnapshot: string;
    now?: number;
  },
): Promise<{ id: string; cookieToken: string; expiresAt: number }> {
  const now = input.now ?? Date.now();
  const id = newId("opl");
  const cookieToken = bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
  const cookieTokenHash = await hashToken(cookieToken);
  const expiresAt = now + OIDC_PENDING_TTL_MS;

  await db
    .prepare("DELETE FROM oidc_pending_links WHERE expires_at <= ?")
    .bind(now)
    .run();

  await db
    .prepare(
      `INSERT INTO oidc_pending_links (
        id, cookie_token_hash, kind, target_user_id,
        provider, issuer, subject, email_snapshot,
        expires_at, consumed_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
    )
    .bind(
      id,
      cookieTokenHash,
      input.kind,
      input.targetUserId,
      input.provider,
      input.issuer,
      input.subject,
      input.emailSnapshot,
      expiresAt,
      now,
    )
    .run();

  return { id, cookieToken, expiresAt };
}

export async function getActiveOidcPendingLink(
  db: D1Database,
  cookieToken: string,
  input: {
    kind: OidcPendingLinkKind;
    targetUserId?: string;
    now?: number;
  },
): Promise<OidcPendingLinkRow | null> {
  if (!cookieToken) return null;
  const now = input.now ?? Date.now();
  const cookieTokenHash = await hashToken(cookieToken);

  if (input.targetUserId) {
    const row = await db
      .prepare(
        `SELECT * FROM oidc_pending_links
         WHERE cookie_token_hash = ?
           AND kind = ?
           AND target_user_id = ?
           AND consumed_at IS NULL
           AND expires_at > ?
         LIMIT 1`,
      )
      .bind(cookieTokenHash, input.kind, input.targetUserId, now)
      .first<OidcPendingLinkRow>();
    return row ?? null;
  }

  const row = await db
    .prepare(
      `SELECT * FROM oidc_pending_links
       WHERE cookie_token_hash = ?
         AND kind = ?
         AND consumed_at IS NULL
         AND expires_at > ?
       LIMIT 1`,
    )
    .bind(cookieTokenHash, input.kind, now)
    .first<OidcPendingLinkRow>();
  return row ?? null;
}

export async function consumeOidcPendingLink(
  db: D1Database,
  cookieToken: string,
  input: {
    kind: OidcPendingLinkKind;
    targetUserId: string;
    now?: number;
  },
): Promise<OidcPendingLinkRow | null> {
  if (!cookieToken) return null;
  const now = input.now ?? Date.now();
  const cookieTokenHash = await hashToken(cookieToken);

  const row = await db
    .prepare(
      `UPDATE oidc_pending_links
       SET consumed_at = ?
       WHERE cookie_token_hash = ?
         AND kind = ?
         AND target_user_id = ?
         AND consumed_at IS NULL
         AND expires_at > ?
       RETURNING *`,
    )
    .bind(now, cookieTokenHash, input.kind, input.targetUserId, now)
    .first<OidcPendingLinkRow>();

  return row ?? null;
}

export async function discardOidcPendingLink(
  db: D1Database,
  cookieToken: string,
  now = Date.now(),
): Promise<void> {
  if (!cookieToken) return;
  const cookieTokenHash = await hashToken(cookieToken);
  await db
    .prepare(
      `UPDATE oidc_pending_links
       SET consumed_at = ?
       WHERE cookie_token_hash = ? AND consumed_at IS NULL`,
    )
    .bind(now, cookieTokenHash)
    .run();
}

/**
 * Complete or safely discard a browser-bound `collision` pending link after
 * an interactive password or Passkey login succeeds.
 */
export async function completeCollisionPendingLinkIfPresent(
  db: D1Database,
  request: Request,
  userId: string,
  currentSessionToken: string,
  now = Date.now(),
): Promise<{ oidcLinked: boolean; clearPendingCookie: string | null }> {
  const cookieToken = oidcPendingTokenFromCookie(request);
  if (!cookieToken) {
    return { oidcLinked: false, clearPendingCookie: null };
  }

  const secure =
    new URL(request.url).protocol === "https:" ||
    request.headers.get("X-Forwarded-Proto") === "https";
  const clearCookie = clearOidcPendingCookieHeader(secure);

  const active = await getActiveOidcPendingLink(db, cookieToken, {
    kind: "collision",
    now,
  });
  if (!active) {
    return { oidcLinked: false, clearPendingCookie: clearCookie };
  }

  // Different user signed in on the same browser: discard without attaching!
  if (active.target_user_id !== userId) {
    await discardOidcPendingLink(db, cookieToken, now);
    return { oidcLinked: false, clearPendingCookie: clearCookie };
  }

  const consumed = await consumeOidcPendingLink(db, cookieToken, {
    kind: "collision",
    targetUserId: userId,
    now,
  });
  if (!consumed) {
    return { oidcLinked: false, clearPendingCookie: clearCookie };
  }

  // Verify (issuer, subject) is not already bound to another user.
  const existing = await db
    .prepare(
      `SELECT user_id FROM user_federated_identities
       WHERE issuer = ? AND subject = ? LIMIT 1`,
    )
    .bind(consumed.issuer, consumed.subject)
    .first<{ user_id: string }>();

  if (existing && existing.user_id !== userId) {
    return { oidcLinked: false, clearPendingCookie: clearCookie };
  }

  if (!existing) {
    const insertRes = await db
      .prepare(
        `INSERT INTO user_federated_identities (id, user_id, issuer, subject, email_snapshot, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(issuer, subject) DO NOTHING`,
      )
      .bind(
        newId("fid"),
        userId,
        consumed.issuer,
        consumed.subject,
        consumed.email_snapshot,
        now,
      )
      .run();

    if ((insertRes.meta?.changes ?? 0) === 0) {
      // Concurrent bind occurred — never turn a valid login into 500.
      return { oidcLinked: false, clearPendingCookie: clearCookie };
    }
  }

  await destroyOtherSessions(db, userId, currentSessionToken);
  return { oidcLinked: true, clearPendingCookie: clearCookie };
}

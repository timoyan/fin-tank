/** One-time registration invites (separate from ledger_invites). */

import { newId } from "#fn/authn/session";
import { generateInviteToken, hashInviteToken } from "./inviteTokens";

export type RegisterMode = "invite" | "closed" | "open";

export const DEFAULT_REG_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const REG_INVITE_CREATE_MAX_PER_HOUR = 10;

export type RegistrationInviteRow = {
  id: string;
  token_hash: string;
  status: string;
  expires_at: number;
  created_by: string | null;
  used_by: string | null;
  used_at: number | null;
  created_at: number;
  updated_at: number;
};

export function parseRegisterMode(
  raw: string | undefined | null,
): RegisterMode {
  const v = String(raw || "open")
    .trim()
    .toLowerCase();
  if (v === "invite" || v === "closed" || v === "open") return v;
  return "open";
}

export function isBootstrapOpen(
  mode: RegisterMode,
  bootstrapEnv: string | undefined | null,
  userCount: number,
): boolean {
  if (mode !== "invite") return false;
  if (
    String(bootstrapEnv || "")
      .trim()
      .toLowerCase() === "false"
  )
    return false;
  return userCount === 0;
}

export async function countUsers(db: D1Database): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) AS c FROM users")
    .first<{ c: number }>();
  return row?.c ?? 0;
}

export async function registrationInviteCreateAllowed(
  db: D1Database,
  userId: string,
  maxPerWindow = REG_INVITE_CREATE_MAX_PER_HOUR,
  windowMs = 60 * 60 * 1000,
): Promise<boolean> {
  const since = Date.now() - windowMs;
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS c FROM registration_invites
       WHERE created_by = ? AND created_at > ?`,
    )
    .bind(userId, since)
    .first<{ c: number }>();
  return (row?.c ?? 0) < maxPerWindow;
}

export async function createRegistrationInvite(
  db: D1Database,
  createdBy: string,
  expiresInMs = DEFAULT_REG_INVITE_TTL_MS,
): Promise<{ id: string; token: string; expires_at: number }> {
  const token = generateInviteToken();
  const tokenHash = await hashInviteToken(token);
  const id = newId("reginv");
  const now = Date.now();
  const expires_at = now + expiresInMs;
  await db
    .prepare(
      `INSERT INTO registration_invites
       (id, token_hash, status, expires_at, created_by, used_by, used_at, created_at, updated_at)
       VALUES (?, ?, 'pending', ?, ?, NULL, NULL, ?, ?)`,
    )
    .bind(id, tokenHash, expires_at, createdBy, now, now)
    .run();
  return { id, token, expires_at };
}

/**
 * Consume a pending invite atomically.
 * Returns null if invalid / used / revoked / expired.
 */
export async function consumeRegistrationInvite(
  db: D1Database,
  rawToken: string,
  usedBy: string,
): Promise<{ id: string } | null> {
  const token = (rawToken || "").trim();
  if (!token || token.length < 32) return null;

  const tokenHash = await hashInviteToken(token);
  const now = Date.now();

  const invite = await db
    .prepare(
      `SELECT id, status, expires_at FROM registration_invites
       WHERE token_hash = ? LIMIT 1`,
    )
    .bind(tokenHash)
    .first<{ id: string; status: string; expires_at: number }>();

  if (!invite) return null;
  if (invite.status === "revoked" || invite.status === "used") return null;
  if (invite.status === "expired" || invite.expires_at < now) {
    if (invite.status === "pending") {
      await db
        .prepare(
          `UPDATE registration_invites
           SET status = 'expired', updated_at = ? WHERE id = ? AND status = 'pending'`,
        )
        .bind(now, invite.id)
        .run();
    }
    return null;
  }
  if (invite.status !== "pending") return null;

  const result = await db
    .prepare(
      `UPDATE registration_invites
       SET status = 'used', used_by = ?, used_at = ?, updated_at = ?
       WHERE id = ? AND status = 'pending' AND expires_at >= ?`,
    )
    .bind(usedBy, now, now, invite.id, now)
    .run();

  if (!result.meta.changes) return null;
  return { id: invite.id };
}

/**
 * Check if an invite is valid without consuming it (using pre-hashed SHA-256 token).
 */
export async function checkRegistrationInviteHashIsValid(
  db: D1Database,
  tokenHash: string,
): Promise<boolean> {
  const hash = (tokenHash || "").trim();
  if (!hash) return false;
  const now = Date.now();
  const invite = await db
    .prepare(
      `SELECT status, expires_at FROM registration_invites
       WHERE token_hash = ? LIMIT 1`,
    )
    .bind(hash)
    .first<{ status: string; expires_at: number }>();

  if (!invite) return false;
  if (invite.status !== "pending") return false;
  if (invite.expires_at < now) return false;
  return true;
}

/**
 * Consume a pending invite atomically by pre-hashed SHA-256 token.
 */
export async function consumeRegistrationInviteByHash(
  db: D1Database,
  tokenHash: string,
  usedBy: string,
): Promise<{ id: string } | null> {
  const hash = (tokenHash || "").trim();
  if (!hash) return null;
  const now = Date.now();
  const invite = await db
    .prepare(
      `SELECT id, status, expires_at FROM registration_invites
       WHERE token_hash = ? LIMIT 1`,
    )
    .bind(hash)
    .first<{ id: string; status: string; expires_at: number }>();

  if (!invite) return null;
  if (invite.status === "revoked" || invite.status === "used") return null;
  if (invite.status === "expired" || invite.expires_at < now) {
    if (invite.status === "pending") {
      await db
        .prepare(
          `UPDATE registration_invites
           SET status = 'expired', updated_at = ? WHERE id = ? AND status = 'pending'`,
        )
        .bind(now, invite.id)
        .run();
    }
    return null;
  }
  if (invite.status !== "pending") return null;

  const result = await db
    .prepare(
      `UPDATE registration_invites
       SET status = 'used', used_by = ?, used_at = ?, updated_at = ?
       WHERE id = ? AND status = 'pending' AND expires_at >= ?`,
    )
    .bind(usedBy, now, now, invite.id, now)
    .run();

  if (!result.meta.changes) return null;
  return { id: invite.id };
}

/**
 * Check if an invite is valid without consuming it.
 * Useful for preventing email enumeration before consumption.
 */
export async function checkRegistrationInviteIsValid(
  db: D1Database,
  rawToken: string,
): Promise<boolean> {
  const token = (rawToken || "").trim();
  if (!token || token.length < 32) return false;

  const tokenHash = await hashInviteToken(token);
  return checkRegistrationInviteHashIsValid(db, tokenHash);
}

export async function listRegistrationInvitesForCreator(
  db: D1Database,
  createdBy: string,
): Promise<
  Array<{
    id: string;
    status: string;
    expires_at: number;
    used_by: string | null;
    used_at: number | null;
    created_at: number;
  }>
> {
  const now = Date.now();
  // Lazy-expire pending rows past expires_at for list accuracy
  await db
    .prepare(
      `UPDATE registration_invites
       SET status = 'expired', updated_at = ?
       WHERE created_by = ? AND status = 'pending' AND expires_at < ?`,
    )
    .bind(now, createdBy, now)
    .run();

  const { results } = await db
    .prepare(
      `SELECT id, status, expires_at, used_by, used_at, created_at
       FROM registration_invites
       WHERE created_by = ?
       ORDER BY created_at DESC
       LIMIT 50`,
    )
    .bind(createdBy)
    .all<{
      id: string;
      status: string;
      expires_at: number;
      used_by: string | null;
      used_at: number | null;
      created_at: number;
    }>();
  return results || [];
}

export async function revokeRegistrationInvite(
  db: D1Database,
  inviteId: string,
  createdBy: string,
): Promise<"ok" | "not_found" | "not_pending"> {
  const existing = await db
    .prepare(
      `SELECT id, status FROM registration_invites
       WHERE id = ? AND created_by = ? LIMIT 1`,
    )
    .bind(inviteId, createdBy)
    .first<{ id: string; status: string }>();

  if (!existing) return "not_found";
  if (existing.status !== "pending") return "not_pending";

  const now = Date.now();
  await db
    .prepare(
      `UPDATE registration_invites
       SET status = 'revoked', updated_at = ?
       WHERE id = ? AND created_by = ? AND status = 'pending'`,
    )
    .bind(now, inviteId, createdBy)
    .run();
  return "ok";
}

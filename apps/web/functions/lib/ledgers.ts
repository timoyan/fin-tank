/** Ledger membership + invite helpers (Phase D L2) */

import type { UserSessionPrincipal } from "#fn/authn/types";
import { type AuthUser, jsonError, newId, normalizeEmail } from "./auth";
import { generateInviteToken, hashInviteToken } from "./inviteTokens";
import {
  canWriteWhenSharingPaused,
  isSharedContainerClosed,
  inviteAcceptAllowed as sharingInviteAcceptAllowed,
  inviteCreateAllowed as sharingInviteCreateAllowed,
  isSharingPaused as sharingIsPaused,
} from "./sharing";

export { generateInviteToken, hashInviteToken };

export type LedgerRole = "owner" | "editor" | "viewer";

export type LedgerRow = {
  user_id: string;
  id: string;
  name: string;
  start_date: string;
  end_date: string | null;
  note: string | null;
  status: string;
  sharing_paused: number;
  sharing_paused_at: number | null;
  allow_mcp_access: number;
  updated_at: number;
  is_deleted: number;
};

export type MemberRow = {
  ledger_id: string;
  user_id: string;
  role: LedgerRole;
  updated_at: number;
  nickname?: string;
  email?: string;
};

const ROLE_RANK: Record<LedgerRole, number> = {
  viewer: 1,
  editor: 2,
  owner: 3,
};

export function isLedgerRole(v: unknown): v is LedgerRole {
  return v === "owner" || v === "editor" || v === "viewer";
}

export function roleAtLeast(role: LedgerRole, min: LedgerRole): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[min];
}

export function isSharingPaused(
  ledger: { sharing_paused?: number | null } | null | undefined,
): boolean {
  return sharingIsPaused(ledger);
}

/** Paused: only owner may write ledger fields / expenses; members still read. */
export function canWriteLedgerWhenPaused(
  role: LedgerRole,
  ledger: { sharing_paused?: number | null } | null | undefined,
): boolean {
  return canWriteWhenSharingPaused(role, ledger);
}

/** Closed (incl. legacy settled): nobody may write expenses/categories. */
export function isLedgerClosed(
  ledger: { status?: string | null } | null | undefined,
): boolean {
  return isSharedContainerClosed(ledger);
}

/** Normalize client/DB status; legacy `"settled"` → `"closed"`. */
export function normalizeLedgerStatus(status: unknown): "open" | "closed" {
  const s = String(status || "open");
  if (s === "closed" || s === "settled") return "closed";
  return "open";
}

export async function findLedgerById(
  db: D1Database,
  ledgerId: string,
): Promise<LedgerRow | null> {
  const row = await db
    .prepare(
      `SELECT user_id, id, name, start_date, end_date, note, status,
              sharing_paused, sharing_paused_at, allow_mcp_access, updated_at, is_deleted
       FROM ledgers WHERE id = ? LIMIT 1`,
    )
    .bind(ledgerId)
    .first<LedgerRow>();
  return row || null;
}

export async function getMembership(
  db: D1Database,
  ledgerId: string,
  userId: string,
): Promise<MemberRow | null> {
  const row = await db
    .prepare(
      `SELECT ledger_id, user_id, role, updated_at
       FROM ledger_members WHERE ledger_id = ? AND user_id = ? LIMIT 1`,
    )
    .bind(ledgerId, userId)
    .first<MemberRow>();
  if (!row) return null;
  return {
    ...row,
    role: isLedgerRole(row.role) ? row.role : "viewer",
  };
}

export async function requireMembership(
  db: D1Database,
  ledgerId: string,
  user: AuthUser | UserSessionPrincipal,
  minRole: LedgerRole = "viewer",
): Promise<MemberRow | Response> {
  const userId = "userId" in user ? user.userId : user.id;
  const ledger = await findLedgerById(db, ledgerId);
  if (!ledger || ledger.is_deleted === 1) {
    return jsonError(
      "Ledger not found (尚未同步到伺服器？請先同步後再邀請)",
      404,
    );
  }
  let member = await getMembership(db, ledgerId, userId);
  // Legacy: owner row missing → treat ledgers.user_id as owner and backfill
  if (!member && ledger.user_id === userId) {
    const now = Date.now();
    await db
      .prepare(
        `INSERT OR IGNORE INTO ledger_members (ledger_id, user_id, role, updated_at)
         VALUES (?, ?, 'owner', ?)`,
      )
      .bind(ledgerId, userId, now)
      .run();
    member = {
      ledger_id: ledgerId,
      user_id: userId,
      role: "owner",
      updated_at: now,
    };
  }
  if (!member) return jsonError("Forbidden", 403);
  if (!roleAtLeast(member.role, minRole)) {
    return jsonError("Insufficient role", 403);
  }
  return member;
}

export function isMemberRow(value: MemberRow | Response): value is MemberRow {
  return !(value instanceof Response);
}

export async function ensureOwnerMember(
  db: D1Database,
  ledgerId: string,
  ownerUserId: string,
  updatedAt: number,
): Promise<D1PreparedStatement> {
  return db
    .prepare(
      `INSERT INTO ledger_members (ledger_id, user_id, role, updated_at)
       VALUES (?, ?, 'owner', ?)
       ON CONFLICT(ledger_id, user_id) DO UPDATE SET
         role = 'owner',
         updated_at = excluded.updated_at
       WHERE excluded.updated_at > ledger_members.updated_at`,
    )
    .bind(ledgerId, ownerUserId, updatedAt);
}

export async function countActiveMembers(
  db: D1Database,
  ledgerId: string,
): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) AS c FROM ledger_members WHERE ledger_id = ?")
    .bind(ledgerId)
    .first<{ c: number }>();
  return row?.c ?? 0;
}

export async function isPayerMember(
  db: D1Database,
  ledgerId: string,
  payerUserId: string | null | undefined,
): Promise<boolean> {
  if (!payerUserId) return true;
  const m = await getMembership(db, ledgerId, payerUserId);
  return !!m;
}

/** Split party whitelist: ledger member OR active (non-deleted) participant. */
export async function isSplitPartyAllowed(
  db: D1Database,
  ledgerId: string,
  partyId: string | null | undefined,
): Promise<boolean> {
  if (!partyId) return true;
  if (await isPayerMember(db, ledgerId, partyId)) return true;
  const row = await db
    .prepare(
      `SELECT id FROM ledger_participants
       WHERE ledger_id = ? AND id = ? AND is_deleted = 0 LIMIT 1`,
    )
    .bind(ledgerId, partyId)
    .first<{ id: string }>();
  return !!row;
}

export type ParticipantRow = {
  ledger_id: string;
  id: string;
  display_name: string;
  linked_user_id: string | null;
  updated_at: number;
  is_deleted: number;
};

export async function findParticipant(
  db: D1Database,
  ledgerId: string,
  participantId: string,
): Promise<ParticipantRow | null> {
  const row = await db
    .prepare(
      `SELECT ledger_id, id, display_name, linked_user_id, updated_at, is_deleted
       FROM ledger_participants
       WHERE ledger_id = ? AND id = ? LIMIT 1`,
    )
    .bind(ledgerId, participantId)
    .first<ParticipantRow>();
  return row || null;
}

/** Soft rate limit: max N invite creates per user per window (ledger table). */
export async function inviteCreateAllowed(
  db: D1Database,
  userId: string,
  maxPerWindow = 20,
  windowMs = 60 * 60 * 1000,
): Promise<boolean> {
  return sharingInviteCreateAllowed(
    db,
    userId,
    "ledger",
    maxPerWindow,
    windowMs,
  );
}

export async function inviteAcceptAllowed(
  db: D1Database,
  userId: string,
  maxPerWindow = 30,
  windowMs = 60 * 60 * 1000,
): Promise<boolean> {
  return sharingInviteAcceptAllowed(
    db,
    userId,
    "ledger",
    maxPerWindow,
    windowMs,
  );
}

export function normalizeInviteEmail(
  email: string | null | undefined,
): string | null {
  if (!email || !String(email).trim()) return null;
  const n = normalizeEmail(String(email));
  if (!n.includes("@")) return null;
  return n;
}

export { jsonError, newId };

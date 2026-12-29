/** Shared portfolio book membership and permission helpers. */

import type { UserSessionPrincipal } from "#fn/authn/types";
import { authorize, userSessionFromAuthUser } from "#fn/authz";
import { type AuthUser, jsonError, newId, normalizeEmail } from "./auth";
import { generateInviteToken, hashInviteToken } from "./inviteTokens";
import {
  inviteAcceptAllowed as sharingInviteAcceptAllowed,
  inviteCreateAllowed as sharingInviteCreateAllowed,
} from "./sharing";

export { generateInviteToken, hashInviteToken };
export type PortfolioRole = "owner" | "editor" | "viewer";
export type PortfolioBookRow = {
  user_id: string;
  id: string;
  name: string;
  currency: string;
  status: string;
  sharing_paused: number;
  sharing_paused_at: number | null;
  allow_mcp_access: number;
  updated_at: number;
  is_deleted: number;
};
export type PortfolioMemberRow = {
  book_id: string;
  user_id: string;
  role: PortfolioRole;
  updated_at: number;
  nickname?: string;
  email?: string;
};
const rank: Record<PortfolioRole, number> = { viewer: 1, editor: 2, owner: 3 };
export const isPortfolioRole = (v: unknown): v is PortfolioRole =>
  v === "owner" || v === "editor" || v === "viewer";
export const portfolioRoleAtLeast = (r: PortfolioRole, min: PortfolioRole) =>
  rank[r] >= rank[min];
export const normalizePortfolioBookStatus = (s: unknown): "open" | "closed" =>
  s === "closed" ? "closed" : "open";
export const isPortfolioBookClosed = (
  b: { status?: string | null } | null | undefined,
) => normalizePortfolioBookStatus(b?.status) === "closed";
export const canWritePortfolioBook = (
  r: PortfolioRole,
  b: { sharing_paused?: number | null; status?: string | null },
) =>
  authorize(
    userSessionFromAuthUser({ id: "", email: "", nickname: "" }),
    "shared.write",
    {
      kind: "shared_container",
      containerKind: "portfolio_book",
      containerId: "",
      role: r,
      status: b.status,
      sharingPaused: b.sharing_paused,
    },
  ).allow;
export async function findPortfolioBookById(db: D1Database, id: string) {
  return (
    (await db
      .prepare(
        "SELECT user_id,id,name,currency,status,sharing_paused,sharing_paused_at,allow_mcp_access,updated_at,is_deleted FROM portfolio_books WHERE id = ? LIMIT 1",
      )
      .bind(id)
      .first<PortfolioBookRow>()) || null
  );
}
export async function getPortfolioMembership(
  db: D1Database,
  bookId: string,
  userId: string,
) {
  const row = await db
    .prepare(
      "SELECT book_id,user_id,role,updated_at FROM portfolio_members WHERE book_id=? AND user_id=? LIMIT 1",
    )
    .bind(bookId, userId)
    .first<PortfolioMemberRow>();
  return row
    ? { ...row, role: isPortfolioRole(row.role) ? row.role : "viewer" }
    : null;
}
export async function requirePortfolioMembership(
  db: D1Database,
  bookId: string,
  user: AuthUser | UserSessionPrincipal,
  min: PortfolioRole = "viewer",
): Promise<PortfolioMemberRow | Response> {
  const userId = "userId" in user ? user.userId : user.id;
  const b = await findPortfolioBookById(db, bookId);
  if (!b || b.is_deleted === 1)
    return jsonError("Portfolio book not found", 404);
  let m = await getPortfolioMembership(db, bookId, userId);
  if (!m && b.user_id === userId) {
    const now = Date.now();
    await db
      .prepare(
        "INSERT OR IGNORE INTO portfolio_members (book_id,user_id,role,updated_at) VALUES (?,?,'owner',?)",
      )
      .bind(bookId, userId, now)
      .run();
    m = { book_id: bookId, user_id: userId, role: "owner", updated_at: now };
  }
  if (!m) return jsonError("Forbidden", 403);
  if (!portfolioRoleAtLeast(m.role, min))
    return jsonError("Insufficient role", 403);
  return m;
}
export const isPortfolioMemberRow = (
  v: PortfolioMemberRow | Response,
): v is PortfolioMemberRow => !(v instanceof Response);
export async function ensurePortfolioOwnerMember(
  db: D1Database,
  bookId: string,
  userId: string,
  updatedAt: number,
) {
  return db
    .prepare(
      "INSERT INTO portfolio_members (book_id,user_id,role,updated_at) VALUES (?,?,'owner',?) ON CONFLICT(book_id,user_id) DO UPDATE SET role='owner', updated_at=excluded.updated_at WHERE excluded.updated_at > portfolio_members.updated_at",
    )
    .bind(bookId, userId, updatedAt);
}
export async function portfolioInviteCreateAllowed(
  db: D1Database,
  userId: string,
) {
  return sharingInviteCreateAllowed(db, userId, "portfolio");
}
export async function portfolioInviteAcceptAllowed(
  db: D1Database,
  userId: string,
) {
  return sharingInviteAcceptAllowed(db, userId, "portfolio");
}
export const normalizePortfolioInviteEmail = (
  email: string | null | undefined,
) => {
  if (!email || !String(email).trim()) return null;
  const v = normalizeEmail(String(email));
  return v.includes("@") ? v : null;
};

export type PortfolioParticipantRow = {
  book_id: string;
  id: string;
  display_name: string;
  linked_user_id: string | null;
  updated_at: number;
  is_deleted: number;
};

export async function findPortfolioParticipant(
  db: D1Database,
  bookId: string,
  participantId: string,
): Promise<PortfolioParticipantRow | null> {
  const row = await db
    .prepare(
      `SELECT book_id, id, display_name, linked_user_id, updated_at, is_deleted
       FROM portfolio_participants
       WHERE book_id = ? AND id = ? LIMIT 1`,
    )
    .bind(bookId, participantId)
    .first<PortfolioParticipantRow>();
  return row || null;
}

export { jsonError, newId };

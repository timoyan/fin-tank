import type { InviteTableName, SharedContainerKind } from "./types";

export const INVITE_CREATE_MAX_PER_HOUR = 20;
export const INVITE_ACCEPT_MAX_PER_HOUR = 30;
export const INVITE_RATE_WINDOW_MS = 60 * 60 * 1000;

const INVITE_TABLE: Record<SharedContainerKind, InviteTableName> = {
  ledger: "ledger_invites",
  portfolio: "portfolio_invites",
};

export function inviteTableForKind(kind: SharedContainerKind): InviteTableName {
  return INVITE_TABLE[kind];
}

export function inviteCreateAllowedByCount(
  count: number,
  maxPerWindow = INVITE_CREATE_MAX_PER_HOUR,
): boolean {
  return count < maxPerWindow;
}

export function inviteAcceptAllowedByCount(
  count: number,
  maxPerWindow = INVITE_ACCEPT_MAX_PER_HOUR,
): boolean {
  return count < maxPerWindow;
}

export async function inviteCreateAllowed(
  db: D1Database,
  userId: string,
  kind: SharedContainerKind,
  maxPerWindow = INVITE_CREATE_MAX_PER_HOUR,
  windowMs = INVITE_RATE_WINDOW_MS,
): Promise<boolean> {
  const table = inviteTableForKind(kind);
  const since = Date.now() - windowMs;
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS c FROM ${table} WHERE created_by = ? AND created_at > ?`,
    )
    .bind(userId, since)
    .first<{ c: number }>();
  return inviteCreateAllowedByCount(row?.c ?? 0, maxPerWindow);
}

export async function inviteAcceptAllowed(
  db: D1Database,
  userId: string,
  kind: SharedContainerKind,
  maxPerWindow = INVITE_ACCEPT_MAX_PER_HOUR,
  windowMs = INVITE_RATE_WINDOW_MS,
): Promise<boolean> {
  const table = inviteTableForKind(kind);
  const since = Date.now() - windowMs;
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS c FROM ${table}
       WHERE accepted_by = ? AND updated_at > ? AND status = 'accepted'`,
    )
    .bind(userId, since)
    .first<{ c: number }>();
  return inviteAcceptAllowedByCount(row?.c ?? 0, maxPerWindow);
}

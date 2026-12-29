import type { SharedContainerFlags, SharedRole } from "./types";

export function isSharingPaused(
  container: { sharing_paused?: number | null } | null | undefined,
): boolean {
  return container?.sharing_paused === 1;
}

/** Closed includes ledger legacy `"settled"`. */
export function isSharedContainerClosed(
  container: { status?: string | null } | null | undefined,
): boolean {
  const s = String(container?.status || "");
  return s === "closed" || s === "settled";
}

export function canWriteSharedContainer(
  role: SharedRole,
  container: SharedContainerFlags | null | undefined,
): boolean {
  if (isSharedContainerClosed(container)) return false;
  if (isSharingPaused(container)) return role === "owner";
  return role === "owner" || role === "editor";
}

/** Pause-only helper: when not paused, does not consult role. */
export function canWriteWhenSharingPaused(
  role: SharedRole,
  container: { sharing_paused?: number | null } | null | undefined,
): boolean {
  if (!isSharingPaused(container)) return true;
  return role === "owner";
}

export function canManageInvites(role: SharedRole): boolean {
  return role === "owner";
}

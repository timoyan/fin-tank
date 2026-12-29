/** Cooldown for force local resync (success-only). Independent of finance persist. */

export const FORCE_RESYNC_COOLDOWN_MS = 600_000;

export function forceResyncCooldownStorageKey(userId: string): string {
  return `fin_tank_force_resync_at:${userId}`;
}

export function getForceResyncLastSuccessAt(
  userId: string,
  storage: Pick<Storage, "getItem"> = localStorage,
): number | null {
  if (!userId) return null;
  const raw = storage.getItem(forceResyncCooldownStorageKey(userId));
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function getForceResyncRemainingMs(
  userId: string,
  now: number = Date.now(),
  storage: Pick<Storage, "getItem"> = localStorage,
): number {
  const last = getForceResyncLastSuccessAt(userId, storage);
  if (last == null) return 0;
  return Math.max(0, last + FORCE_RESYNC_COOLDOWN_MS - now);
}

export function recordForceResyncSuccess(
  userId: string,
  now: number = Date.now(),
  storage: Pick<Storage, "setItem"> = localStorage,
): void {
  if (!userId) return;
  storage.setItem(forceResyncCooldownStorageKey(userId), String(now));
}

/** e.g. 「約 9 分鐘後可再試」／「約 45 秒後可再試」 */
export function formatForceResyncCooldownHint(remainingMs: number): string {
  if (remainingMs <= 0) return "";
  const sec = Math.ceil(remainingMs / 1000);
  if (sec < 60) return `約 ${sec} 秒後可再試`;
  const min = Math.ceil(sec / 60);
  return `約 ${min} 分鐘後可再試`;
}

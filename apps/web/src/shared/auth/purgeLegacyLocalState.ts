/** Legacy single-tenant localStorage purge (run before store hydrate / sync). */

export const LEGACY_STORAGE_KEY = "fin_tank_state";
export const LEGACY_PURGE_FLAG = "fin_tank_legacy_purged_v1";
export const USER_STORAGE_PREFIX = "fin_tank_state:";
/** Before auth: persist name that should not hold real data */
export const PENDING_STORAGE_KEY = "fin_tank_state:pending";

export function storageKeyForUser(userId: string): string {
  return `${USER_STORAGE_PREFIX}${userId}`;
}

/**
 * Remove pre-multi-tenant `fin_tank_state` and other non per-user keys.
 * Idempotent via LEGACY_PURGE_FLAG.
 */
export function purgeLegacyLocalState(): void {
  if (typeof localStorage === "undefined") return;
  try {
    if (localStorage.getItem(LEGACY_PURGE_FLAG) === "1") return;

    localStorage.removeItem(LEGACY_STORAGE_KEY);

    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (key === LEGACY_STORAGE_KEY) {
        toRemove.push(key);
        continue;
      }
      // Keep new per-user keys and the purge flag itself
      if (key.startsWith(USER_STORAGE_PREFIX)) continue;
      if (key === LEGACY_PURGE_FLAG) continue;
      // Old accidental variants like fin_tank_state_backup
      if (
        key.startsWith("fin_tank_state") &&
        !key.startsWith(USER_STORAGE_PREFIX)
      ) {
        toRemove.push(key);
      }
    }
    for (const k of toRemove) localStorage.removeItem(k);

    localStorage.setItem(LEGACY_PURGE_FLAG, "1");
  } catch {
    // ignore quota / private mode
  }
}

export function clearUserLocalState(userId: string): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(storageKeyForUser(userId));
  } catch {
    // ignore
  }
}

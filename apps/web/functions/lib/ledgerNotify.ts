/**
 * Fan-out ledger_dirty to online members via UserPresence DO.
 * Best-effort: missing binding / DO errors must not fail HTTP sync.
 */

import { buildLedgerDirtyMessage } from "./ledgerPushProtocol";
import { getUserPresenceStub, type UserPresenceBinding } from "./userPresence";

export type LedgerNotifyEnv = {
  DB: D1Database;
  USER_PRESENCE?: UserPresenceBinding;
};

/** Unique member user_ids for a ledger (includes owner row in ledger_members). */
export async function listLedgerMemberUserIds(
  db: D1Database,
  ledgerId: string,
): Promise<string[]> {
  if (!ledgerId) return [];
  const res = await db
    .prepare("SELECT user_id FROM ledger_members WHERE ledger_id = ?")
    .bind(ledgerId)
    .all<{ user_id: string }>();
  const ids = (res.results || [])
    .map((r) => r.user_id)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
  return [...new Set(ids)];
}

export function uniqueLedgerIds(ids: Iterable<string>): string[] {
  return [...new Set([...ids].filter(Boolean))];
}

/**
 * Notify all members of each dirty ledger (one DO /notify per user, batched ids).
 * Swallows errors so sync/accept still succeed.
 */
export async function notifyLedgersDirty(
  env: LedgerNotifyEnv,
  ledgerIds: Iterable<string>,
  at = Date.now(),
): Promise<void> {
  const ids = uniqueLedgerIds(ledgerIds);
  if (ids.length === 0) return;
  if (!env.USER_PRESENCE) return;

  try {
    const userToLedgers = new Map<string, Set<string>>();
    for (const ledgerId of ids) {
      const members = await listLedgerMemberUserIds(env.DB, ledgerId);
      for (const userId of members) {
        let set = userToLedgers.get(userId);
        if (!set) {
          set = new Set();
          userToLedgers.set(userId, set);
        }
        set.add(ledgerId);
      }
    }

    const payloadAt = at;
    await Promise.all(
      [...userToLedgers.entries()].map(async ([userId, dirtySet]) => {
        const stub = getUserPresenceStub(env.USER_PRESENCE, userId);
        if (!stub) return;
        const body = buildLedgerDirtyMessage([...dirtySet], payloadAt);
        try {
          await stub.fetch("https://user-presence/notify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
        } catch {
          // offline / hibernating DO — poll fallback covers
        }
      }),
    );
  } catch {
    // never fail the caller
  }
}

/** Convenience: single ledger dirty. */
export async function notifyLedgerDirty(
  env: LedgerNotifyEnv,
  ledgerId: string,
  at = Date.now(),
): Promise<void> {
  await notifyLedgersDirty(env, [ledgerId], at);
}

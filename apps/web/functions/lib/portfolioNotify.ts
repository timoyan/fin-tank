/**
 * Fan-out portfolio_dirty to online members via UserPresence DO.
 * Best-effort: missing binding / DO errors must not fail HTTP sync.
 */

import { buildPortfolioDirtyMessage } from "./ledgerPushProtocol";
import { getUserPresenceStub, type UserPresenceBinding } from "./userPresence";

export type PortfolioNotifyEnv = {
  DB: D1Database;
  USER_PRESENCE?: UserPresenceBinding;
};

/** Unique member user_ids for a portfolio book. */
export async function listPortfolioMemberUserIds(
  db: D1Database,
  bookId: string,
): Promise<string[]> {
  if (!bookId) return [];
  const res = await db
    .prepare("SELECT user_id FROM portfolio_members WHERE book_id = ?")
    .bind(bookId)
    .all<{ user_id: string }>();
  const ids = (res.results || [])
    .map((r) => r.user_id)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
  return [...new Set(ids)];
}

export function uniqueBookIds(ids: Iterable<string>): string[] {
  return [...new Set([...ids].filter(Boolean))];
}

/**
 * Notify all members of each dirty book (one DO /notify per user, batched ids).
 * Swallows errors so sync/accept still succeed.
 */
export async function notifyPortfolioBooksDirty(
  env: PortfolioNotifyEnv,
  bookIds: Iterable<string>,
  at = Date.now(),
): Promise<void> {
  const ids = uniqueBookIds(bookIds);
  if (ids.length === 0) return;
  if (!env.USER_PRESENCE) return;

  try {
    const userToBooks = new Map<string, Set<string>>();
    for (const bookId of ids) {
      const members = await listPortfolioMemberUserIds(env.DB, bookId);
      for (const userId of members) {
        let set = userToBooks.get(userId);
        if (!set) {
          set = new Set();
          userToBooks.set(userId, set);
        }
        set.add(bookId);
      }
    }

    const payloadAt = at;
    await Promise.all(
      [...userToBooks.entries()].map(async ([userId, dirtySet]) => {
        const stub = getUserPresenceStub(env.USER_PRESENCE, userId);
        if (!stub) return;
        const body = buildPortfolioDirtyMessage([...dirtySet], payloadAt);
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

/** Convenience: single book dirty. */
export async function notifyPortfolioBookDirty(
  env: PortfolioNotifyEnv,
  bookId: string,
  at = Date.now(),
): Promise<void> {
  await notifyPortfolioBooksDirty(env, [bookId], at);
}

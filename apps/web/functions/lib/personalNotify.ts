/**
 * Notify the writing user of personal_dirty via UserPresence DO.
 * Best-effort: missing binding / DO errors must not fail HTTP sync.
 */

import { buildPersonalDirtyMessage } from "./ledgerPushProtocol";
import { getUserPresenceStub, type UserPresenceBinding } from "./userPresence";

export type PersonalNotifyEnv = {
  USER_PRESENCE?: UserPresenceBinding;
};

/**
 * Notify one user (all their online sessions) with personal read domains.
 * Swallows errors so sync still succeeds.
 */
export async function notifyPersonalDirty(
  env: PersonalNotifyEnv,
  userId: string,
  domains: readonly string[],
  at = Date.now(),
): Promise<void> {
  if (!userId || domains.length === 0) return;
  if (!env.USER_PRESENCE) return;

  try {
    const stub = getUserPresenceStub(env.USER_PRESENCE, userId);
    if (!stub) return;
    const body = buildPersonalDirtyMessage([...domains], at);
    try {
      await stub.fetch("https://user-presence/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch {
      // offline / hibernating DO — focus／boot sync covers
    }
  } catch {
    // never fail the caller
  }
}

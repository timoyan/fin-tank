/** Helpers to reach the per-user UserPresence Durable Object stub. */

export type UserPresenceBinding = DurableObjectNamespace;

export function getUserPresenceStub(
  ns: UserPresenceBinding | undefined,
  userId: string,
): DurableObjectStub | null {
  if (!ns || !userId) return null;
  const id = ns.idFromName(userId);
  return ns.get(id);
}

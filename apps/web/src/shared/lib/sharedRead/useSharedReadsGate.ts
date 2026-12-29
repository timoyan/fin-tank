import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";

/**
 * Shared reads open once a session exists and the first sync has settled.
 *
 * `shared` may not import `app`, so the session half arrives as `hasSession`
 * — app-layer callers pass `user != null` (`useCatalogSessionEnabled` is the
 * equivalent one-liner for personal reads).
 */
export function useSharedReadsEnabled(hasSession = true): boolean {
  const readsReady = usePersonalReadsEnabled();
  return hasSession && readsReady;
}

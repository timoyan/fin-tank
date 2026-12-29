import { useSyncExternalStore } from "react";
import { useSharedReadsEnabled } from "@/shared/lib/sharedRead/useSharedReadsGate";

/**
 * /share ledger expense／roster GETs wait until the enter-route ledgers sync
 * settles. Otherwise boot enable + heal invalidate double-hit the same URL.
 * Path via window (not useLocation) so unit tests need no Router; route
 * parents remount/re-render on nav so the check stays current.
 */
let ready = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function getShareLedgerReadsReady(): boolean {
  return ready;
}

export function setShareLedgerReadsReady(next: boolean): void {
  if (ready === next) return;
  ready = next;
  emit();
}

export function useShareLedgerReadsReady(): boolean {
  return useSyncExternalStore(
    (onStoreChange) => {
      listeners.add(onStoreChange);
      return () => {
        listeners.delete(onStoreChange);
      };
    },
    getShareLedgerReadsReady,
    getShareLedgerReadsReady,
  );
}

/** Shared reads, plus /share waits for the visit ledgers sync. */
export function useSharePageLedgerReadsEnabled(hasSession = true): boolean {
  const shared = useSharedReadsEnabled(hasSession);
  const shareReady = useShareLedgerReadsReady();
  // ponytail: window path; subscribe to history if a consumer stays mounted across /share nav
  if (typeof window !== "undefined" && window.location.pathname === "/share") {
    return shared && shareReady;
  }
  return shared;
}

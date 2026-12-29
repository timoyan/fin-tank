import { useSyncExternalStore } from "react";

/**
 * Personal GETs stay disabled until the first sync settle (or offline boot).
 *
 * On that first settle, sync may stale-mark persisted RQ rows *before*
 * opening this gate so enabling fetches once. Later personal／all sync
 * settles invalidate as usual.
 *
 * Boot sync is armed once per userId at module scope so React StrictMode
 * remounts do not fire a second boot sync (useRef resets; this does not).
 */
let ready = false;
let bootArmedForUser: string | null = null;
let lastPersonalOrAllSyncAt = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function getPersonalReadsReady(): boolean {
  return ready;
}

export function setPersonalReadsReady(next: boolean): void {
  if (ready === next) return;
  ready = next;
  emit();
}

/** @returns true if this is the first boot arm for `userId` this session. */
export function armPersonalBootSync(userId: string): boolean {
  if (bootArmedForUser === userId) return false;
  bootArmedForUser = userId;
  return true;
}

export function clearPersonalBootSyncArm(): void {
  bootArmedForUser = null;
}

export function markPersonalOrAllSyncSettled(): void {
  lastPersonalOrAllSyncAt = Date.now();
}

/** Skip focus-driven personal sync right after a personal／all settle. */
export function shouldSkipFocusPersonalSync(cooldownMs = 3000): boolean {
  if (!lastPersonalOrAllSyncAt) return false;
  return Date.now() - lastPersonalOrAllSyncAt < cooldownMs;
}

export function usePersonalReadsEnabled(): boolean {
  return useSyncExternalStore(
    (onStoreChange) => {
      listeners.add(onStoreChange);
      return () => {
        listeners.delete(onStoreChange);
      };
    },
    getPersonalReadsReady,
    getPersonalReadsReady,
  );
}

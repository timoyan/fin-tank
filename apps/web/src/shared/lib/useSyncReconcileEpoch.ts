import { useCallback, useEffect, useRef, useState } from "react";

export type SyncStatusLite = "synced" | "offline" | "syncing";

/**
 * After a local write that changes `sourceIdentity`, wait for syncing→synced
 * before bumping `epoch` so API refetches do not race requestSyncOnWrite.
 * Dirty bumps the fetch generation so in-flight GETs can be ignored via
 * `beginFetch` / `isCurrent`.
 */
export function useSyncReconcileEpoch(
  sourceIdentity: unknown,
  syncStatus: SyncStatusLite,
): {
  epoch: number;
  beginFetch: () => number;
  isCurrent: (gen: number) => boolean;
} {
  const [epoch, setEpoch] = useState(0);
  const dirtyRef = useRef(false);
  const sawSyncingRef = useRef(false);
  const prevRef = useRef(sourceIdentity);
  const fetchGenRef = useRef(0);

  useEffect(() => {
    if (prevRef.current !== sourceIdentity) {
      prevRef.current = sourceIdentity;
      dirtyRef.current = true;
      fetchGenRef.current += 1;
      if (syncStatus === "syncing") {
        sawSyncingRef.current = true;
      }
    }
  }, [sourceIdentity, syncStatus]);

  useEffect(() => {
    if (syncStatus === "syncing" && dirtyRef.current) {
      sawSyncingRef.current = true;
      return;
    }
    if (syncStatus === "synced" && dirtyRef.current && sawSyncingRef.current) {
      dirtyRef.current = false;
      sawSyncingRef.current = false;
      setEpoch((n) => n + 1);
    }
  }, [syncStatus]);

  const beginFetch = useCallback(() => {
    fetchGenRef.current += 1;
    return fetchGenRef.current;
  }, []);

  const isCurrent = useCallback(
    (gen: number) => gen === fetchGenRef.current,
    [],
  );

  return { epoch, beginFetch, isCurrent };
}

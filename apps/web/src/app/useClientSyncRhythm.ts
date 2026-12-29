import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  buildSyncMutationInput,
  hasFinanceQuerySuccessCache,
  mergePendingSyncInput,
  resolveSkipPull,
  resolveSyncScope,
  type SyncMutationInput,
  sharedPollInputs,
} from "@/app/clientSyncRhythmHelpers";
import { api } from "@/shared/api/apiClient";
import { queryKeys } from "@/shared/api/queryKeys";
import type { AuthUser } from "@/shared/auth/authApi";
import {
  armPersonalBootSync,
  clearPersonalBootSyncArm,
  getPersonalReadsReady,
  markPersonalOrAllSyncSettled,
  setPersonalReadsReady,
  shouldSkipFocusPersonalSync,
} from "@/shared/lib/personalReadsGate";
import { setShareLedgerReadsReady } from "@/shared/lib/shareLedgerReadsGate";
import { useFinanceStore } from "@/shared/model/finance/store";
import type { ExchangeRates } from "@/shared/model/finance/types";
import {
  domainsFromSharedDirtyKinds,
  personalDomainsFromDirtyPayload,
  type SharedDirtyKinds,
} from "@/shared/sync/dirtyInvalidate";
import {
  closeLedgerPushWs,
  connectLedgerPushWs,
  isLedgerPushWsConnected,
  nudgeLedgerPushWsReconnect,
} from "@/shared/sync/ledgerPushWs";
import { applyDueSchedules, runClientSync } from "@/shared/sync/runClientSync";
import {
  applySyncInvalidate,
  type SyncInvalidateDomain,
} from "@/shared/sync/syncInvalidate";
import { bindSyncOnWrite, pauseSyncOnWrite } from "@/shared/sync/syncOnWrite";
import {
  needsAnySharedPoll,
  needsSharedLedgerPoll,
  needsSharedPortfolioPoll,
  type SyncScope,
  sharedPollIntervalMs,
} from "@/shared/sync/syncScope";
import { useSyncWhileVisible } from "@/shared/sync/syncWhileVisible";

export {
  hasFinanceQuerySuccessCache,
  sharedPollInputs,
} from "@/app/clientSyncRhythmHelpers";

export function useClientSyncRhythm(user: AuthUser | null) {
  const userId = user?.id ?? null;
  const location = useLocation();
  const queryClient = useQueryClient();
  const updateRates = useFinanceStore((s) => s.updateRates);
  /** Once-per-login `pullSince: 0` heal for /share; cleared only on logout. */
  const shareHealDoneRef = useRef(false);
  /** Per visit to /share — cleared when leaving the route so re-entry can sync. */
  const shareVisitSyncedRef = useRef(false);

  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const [wsLive, setWsLive] = useState(false);
  const [syncStatus, setSyncStatus] = useState<
    "synced" | "offline" | "syncing"
  >(
    typeof navigator !== "undefined" && navigator.onLine ? "synced" : "offline",
  );

  /** Drop overlapping syncs; keep the latest requested scope for one follow-up. */
  const syncInFlightRef = useRef(false);
  const pendingSyncRef = useRef<SyncMutationInput | null>(null);

  const { mutate: runSync } = useMutation({
    mutationFn: async (input: SyncMutationInput = "all") => {
      if (!userId) return;
      const scope = resolveSyncScope(input);
      const pullSince = typeof input === "string" ? undefined : input.pullSince;
      const skipPull = resolveSkipPull(input);
      return runClientSync({
        scope,
        userId,
        ...(pullSince !== undefined ? { pullSince } : {}),
        ...(skipPull ? { skipPull: true } : {}),
      });
    },
    onMutate: () => {
      syncInFlightRef.current = true;
      pauseSyncOnWrite(true);
      setSyncStatus("syncing");
    },
    onSuccess: (data, variables) => {
      setSyncStatus("synced");
      const scope = resolveSyncScope(variables);
      // Hoisted above the scope branch so "first settle enables without
      // invalidating" applies to the personal and shared families alike.
      const openingReads = !getPersonalReadsReady();
      if (scope === "personal" || scope === "all") {
        markPersonalOrAllSyncSettled();
      }
      if (openingReads) {
        // Persist may restore success rows with Infinity staleTime. Mark them
        // stale *before* opening the gate so observers fetch once — enable then
        // invalidate was double-hitting the same GETs (e.g. ledger expenses).
        if (hasFinanceQuerySuccessCache(queryClient)) {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.personal.all,
          });
          void queryClient.invalidateQueries({
            queryKey: queryKeys.shared.all,
          });
        }
        setPersonalReadsReady(true);
        return;
      }
      setPersonalReadsReady(true);
      const unlocksShareReads =
        scope === "ledgers" || (scope === "all" && !resolveSkipPull(variables));
      // P4: present empty `invalidate: []` means quiet pull — do not fall back
      // to wiping personal／shared roots (avoids poll refetch storms).
      // Missing field (undefined) = legacy server → scope-root fallback.
      if (data?.invalidate !== undefined) {
        if (data.invalidate.length > 0) {
          applySyncInvalidate(
            queryClient,
            data.invalidate as SyncInvalidateDomain[],
          );
        }
        if (unlocksShareReads) {
          setShareLedgerReadsReady(true);
        }
        return;
      }
      if (scope === "personal" || scope === "all") {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.personal.all,
        });
      }
      if (scope === "ledgers" || scope === "all") {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.shared.all,
        });
      }
      if (unlocksShareReads) {
        setShareLedgerReadsReady(true);
      }
    },
    onError: (err) => {
      console.error("Sync error:", err);
      setSyncStatus("offline");
      setPersonalReadsReady(true);
      setShareLedgerReadsReady(true);
    },
    onSettled: () => {
      pauseSyncOnWrite(false);
      syncInFlightRef.current = false;
      const pending = pendingSyncRef.current;
      if (pending != null) {
        pendingSyncRef.current = null;
        runSync(pending);
      }
    },
  });

  const triggerSync = useCallback(
    (
      scope: SyncScope = "all",
      opts?: { pullSince?: number; skipPull?: boolean },
    ) => {
      if (!userId) return;
      if (!navigator.onLine) {
        setSyncStatus("offline");
        return;
      }
      // Manual／scheduled sync while online: if push WS dropped, reconnect now
      // instead of waiting for exponential backoff.
      nudgeLedgerPushWsReconnect();
      const input = buildSyncMutationInput(scope, opts);
      if (syncInFlightRef.current) {
        const prev = pendingSyncRef.current;
        pendingSyncRef.current =
          prev == null ? input : mergePendingSyncInput(prev, input);
        return;
      }
      runSync(input);
    },
    [runSync, userId],
  );

  useEffect(() => {
    if (!userId) return;
    // 112: WS healthy → write path push-only (skip GET).
    bindSyncOnWrite(() =>
      triggerSync("all", {
        skipPull: isLedgerPushWsConnected(),
      }),
    );
    return () => bindSyncOnWrite(null);
  }, [triggerSync, userId]);

  useSyncWhileVisible({
    onFocusSync: () => {
      if (!userId) return;
      // /share: WS healthy → dirty invalidate covers freshness; else ledgers sync.
      if (location.pathname === "/share") {
        if (!isLedgerPushWsConnected()) {
          triggerSync("ledgers");
        }
        return;
      }
      // 112: WS healthy → skip personal focus sync (dirty + write path cover).
      if (isLedgerPushWsConnected()) return;
      // DevTools／window focus after boot would otherwise re-sync → invalidate → double GET.
      if (shouldSkipFocusPersonalSync()) return;
      triggerSync("personal");
    },
    shouldPoll: () => {
      if (!userId) return false;
      // 111: WS healthy → no timed shared poll (dirty push covers co-edit).
      if (isLedgerPushWsConnected()) return false;
      const snap = sharedPollInputs(queryClient);
      return needsAnySharedPoll(
        snap.ledgers,
        snap.ledgerMembers,
        snap.books,
        snap.portfolioMembers,
      );
    },
    onPoll: () => {
      if (!userId) return;
      triggerSync("ledgers");
    },
    getPollIntervalMs: () => {
      const snap = sharedPollInputs(queryClient);
      const needsLedger = needsSharedLedgerPoll(
        snap.ledgers,
        snap.ledgerMembers,
      );
      const needsPortfolio = needsSharedPortfolioPoll(
        snap.books,
        snap.portfolioMembers,
      );
      return sharedPollIntervalMs({
        wsConnected: isLedgerPushWsConnected(),
        needsLedgerPoll: needsLedger,
        needsPortfolioPoll: needsPortfolio,
      });
    },
  });

  useEffect(() => {
    if (!userId) {
      setWsLive(false);
      return;
    }
    let dirtyTimer: ReturnType<typeof setTimeout> | null = null;
    let pendingShared: SharedDirtyKinds = {};
    let pendingPersonal: SyncInvalidateDomain[] = [];
    const flushDirtyInvalidate = () => {
      dirtyTimer = null;
      const sharedDomains = domainsFromSharedDirtyKinds(pendingShared);
      const personalDomains = pendingPersonal;
      pendingShared = {};
      pendingPersonal = [];
      const domains = [...sharedDomains];
      for (const d of personalDomains) {
        if (!domains.includes(d)) domains.push(d);
      }
      if (domains.length === 0) return;
      applySyncInvalidate(queryClient, domains);
    };
    const scheduleFlush = () => {
      if (dirtyTimer) clearTimeout(dirtyTimer);
      dirtyTimer = setTimeout(flushDirtyInvalidate, 300);
    };
    const ctrl = connectLedgerPushWs({
      onOpen: () => setWsLive(true),
      onClose: () => setWsLive(false),
      onLedgerDirty: () => {
        pendingShared.ledger = true;
        scheduleFlush();
      },
      onPortfolioDirty: () => {
        pendingShared.portfolio = true;
        scheduleFlush();
      },
      onPersonalDirty: (rawDomains) => {
        for (const d of personalDomainsFromDirtyPayload(rawDomains)) {
          if (!pendingPersonal.includes(d)) pendingPersonal.push(d);
        }
        scheduleFlush();
      },
    });
    return () => {
      if (dirtyTimer) clearTimeout(dirtyTimer);
      ctrl.close();
      closeLedgerPushWs();
      setWsLive(false);
    };
  }, [queryClient, userId]);

  useEffect(() => {
    if (!userId) return;
    const goOnline = () => {
      setIsOnline(true);
      triggerSync("all");
    };
    const goOffline = () => {
      setIsOnline(false);
      setSyncStatus("offline");
    };

    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);

    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [triggerSync, userId]);

  useEffect(() => {
    if (!userId) {
      clearPersonalBootSyncArm();
      setPersonalReadsReady(true);
      setShareLedgerReadsReady(true);
      shareHealDoneRef.current = false;
      shareVisitSyncedRef.current = false;
      // Drop in-memory read cache on logout; per-user RQ disk key is kept for
      // the next login (useFinanceQueryPersist).
      void queryClient.removeQueries({ queryKey: queryKeys.personal.all });
      void queryClient.removeQueries({ queryKey: queryKeys.shared.all });
      return;
    }
    if (!armPersonalBootSync(userId)) return;
    setPersonalReadsReady(false);
    // Hold /share ledger GETs until the enter-route ledgers sync settles —
    // otherwise enable + heal invalidate double-hit the same expenses URL.
    setShareLedgerReadsReady(false);
    // Do not wipe personal／shared here — RQ persist may have restored disk
    // cache for this user; sync settle still invalidates as needed.

    if (navigator.onLine) {
      triggerSync("all");
    } else {
      applyDueSchedules();
      setSyncStatus("offline");
      setPersonalReadsReady(true);
      setShareLedgerReadsReady(true);
    }
  }, [queryClient, triggerSync, userId]);

  useEffect(() => {
    if (!userId) {
      shareHealDoneRef.current = false;
      shareVisitSyncedRef.current = false;
      return;
    }
    if (location.pathname !== "/share") {
      // Keep healDone across leaves; only allow another enter-sync next visit.
      shareVisitSyncedRef.current = false;
      return;
    }
    // Offline: do not burn heal／visit flags — retry when back online.
    if (!isOnline) {
      setShareLedgerReadsReady(true);
      return;
    }
    if (shareVisitSyncedRef.current) return;
    shareVisitSyncedRef.current = true;
    if (!shareHealDoneRef.current) {
      shareHealDoneRef.current = true;
      setShareLedgerReadsReady(false);
      // since=0 heals capital/ledger rows missed while a personal sync_cursor
      // poisoned ledgers polls (cursor index is scope-relative). Once per login.
      triggerSync("ledgers", { pullSince: 0 });
      return;
    }
    // 111: WS healthy → skip re-entry incremental; dirty invalidate covers.
    if (isLedgerPushWsConnected()) {
      setShareLedgerReadsReady(true);
      return;
    }
    setShareLedgerReadsReady(false);
    triggerSync("ledgers");
  }, [isOnline, location.pathname, triggerSync, userId]);

  const { data: ratesData } = useQuery({
    queryKey: ["exchangeRates", userId],
    queryFn: async () => {
      const data = await api.get("rates").json<ExchangeRates>();
      return data;
    },
    refetchInterval: 15 * 60 * 1000,
    enabled: isOnline && Boolean(userId),
  });

  useEffect(() => {
    if (!userId) return;
    if (
      ratesData?.rates &&
      ratesData.updated_at !== useFinanceStore.getState().rates.updated_at
    ) {
      updateRates(ratesData);
    }
  }, [ratesData, updateRates, userId]);

  return { isOnline, wsLive, syncStatus, triggerSync };
}

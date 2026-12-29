import { api } from "@/shared/api/apiClient";
import { fetchFundNav } from "@/shared/api/fundNav";
import {
  canEditLedger,
  canManageLedger,
} from "@/shared/ledger/ledgerMembership";
import type { ServerSyncData } from "@/shared/model/finance/financeActions/types";
import { runDueLoanPayments } from "@/shared/model/finance/loanEngine";
import { runDueSchedules } from "@/shared/model/finance/scheduleEngine";
import {
  scheduleDatesToUtcPayload,
  todayLocalYmd,
} from "@/shared/model/finance/scheduleTime";
import { useFinanceStore } from "@/shared/model/finance/store";
import { isLedgerStatusClosed } from "@/shared/model/finance/types";
import { syncDueInvestBuyPrices } from "@/shared/sync/fundNavAutoSync";
import { hydratePersonalCatchUpSources } from "@/shared/sync/hydratePersonalCatchUp";
import {
  domainsFromOutboundChanges,
  parseSyncDomainVersions,
  parseSyncInvalidateList,
  type SyncInvalidateDomain,
} from "@/shared/sync/syncInvalidate";
import {
  includesLedgersScope,
  includesPersonalScope,
  type SyncScope,
} from "@/shared/sync/syncScope";
import { saneSyncWatermark } from "@/shared/sync/syncWatermark";
import { filterOutboundChanges } from "@/shared/sync/validateOutboundChanges";

interface SyncPullResponse {
  data?: ServerSyncData;
  invalidate?: unknown;
  versions?: unknown;
  timestamp?: number;
  has_more?: boolean;
  next_cursor?: string | null;
}

interface SyncPushResponse {
  success?: boolean;
  server_timestamp?: number;
  funding_locations_balances?: Array<{
    id: string;
    balance: number;
    updated_at: number;
  }>;
  rejected?: Array<{ reason?: string }>;
}

/**
 * Run due schedules + loan payments against local store (catch-up).
 * Hydrates schedules／loans／funding／txs from dedicated GETs first — sync pull
 * omits them (P4), so logout／re-login would otherwise see an empty store.
 * US2／FR-006：在補登 `invest_buy` 排程前，先嘗試一次淨值同步（成功用新價，
 * 失敗/逾時一律吞掉並沿用既有 `last_price`，不阻塞、不拋出補登流程）。
 */
export async function applyDueSchedules() {
  await hydratePersonalCatchUpSources();
  const s = useFinanceStore.getState();
  await syncDueInvestBuyPrices(useFinanceStore.getState(), {
    fetchFundNav,
    setInstrumentPrice: (...args) => s.setInstrumentPrice(...args),
  });
  const result = runDueSchedules(
    {
      getState: () => useFinanceStore.getState(),
      saveTransaction: (tx) => s.saveTransaction(tx),
      transferBetweenTanks: (...args) => s.transferBetweenTanks(...args),
      buyPosition: (input) => s.buyPosition(input),
    },
    todayLocalYmd(),
  );
  if (result.warnings.length > 0) {
    console.warn("Schedule catch-up warnings:", result.warnings);
  }
  const loanResult = runDueLoanPayments(
    {
      getState: () => useFinanceStore.getState(),
      saveTransaction: (tx) => useFinanceStore.getState().saveTransaction(tx),
      patchLoan: (loan) => useFinanceStore.getState().saveLoan(loan),
    },
    todayLocalYmd(),
  );
  if (loanResult.warnings.length > 0) {
    console.warn("Loan catch-up warnings:", loanResult.warnings);
  }
  return result;
}

export type RunClientSyncOptions = {
  scope?: SyncScope;
  userId: string;
  /**
   * Override GET `since` (e.g. `0` to heal missed ledger/portfolio rows).
   * Push still filters against store `last_sync_time` at sync start (unless skipPush).
   */
  pullSince?: number;
  /** Pull only — used by force local resync after clearing cache (avoid echo-push of full dump). */
  skipPush?: boolean;
  /**
   * 112: skip GET pull (push-only). Used when WS healthy on write path.
   * Ignored when `pullSince` is set (heal must pull).
   */
  skipPull?: boolean;
};

export type RunClientSyncResult = {
  serverTime: number;
  /**
   * Domains from pull `invalidate` when the field was present (may be `[]`
   * for a quiet P4 pull). `undefined` means a legacy response without the
   * field — settle should fall back to scope-root invalidate.
   */
  invalidate: SyncInvalidateDomain[] | undefined;
};

/**
 * Pull then push client sync for the given scope.
 * Used as the React Query mutationFn from App.
 */
export async function runClientSync({
  scope = "all",
  userId,
  pullSince: pullSinceOpt,
  skipPush = false,
  skipPull: skipPullOpt = false,
}: RunClientSyncOptions): Promise<RunClientSyncResult> {
  let storeState = useFinanceStore.getState();
  const lastSync = saneSyncWatermark(storeState.last_sync_time);
  if (lastSync !== (storeState.last_sync_time || 0)) {
    useFinanceStore.setState({ last_sync_time: lastSync });
    storeState = useFinanceStore.getState();
  }
  const pullSince = pullSinceOpt !== undefined ? pullSinceOpt : lastSync;
  // Explicit heal `pullSince` always pulls.
  const skipPull = skipPullOpt && pullSinceOpt === undefined;
  const advanceWatermark = includesPersonalScope(scope);

  let newServerTime = lastSync;
  const invalidateAcc = new Set<SyncInvalidateDomain>();
  let sawInvalidateField = false;

  if (!skipPull) {
    try {
      let hasMore = true;
      // Cursor table index is scope-relative. Never resume a personal/all cursor
      // on ledgers-only (skips portfolioCapitalEvents). In-loop pages still chain.
      let nextCursor =
        scope === "ledgers" ? null : (storeState.sync_cursor ?? null);

      const storedVersions = storeState.sync_domain_versions ?? {};
      const versionsJson =
        Object.keys(storedVersions).length > 0
          ? JSON.stringify(storedVersions)
          : "";
      // Cap oversized watermark payload (ignore → legacy vs since).
      const versionsParam =
        versionsJson && versionsJson.length <= 2048
          ? `&versions=${encodeURIComponent(versionsJson)}`
          : "";

      // 060 keyset pagination: next_cursor is opaque continuation token (pass-through only)
      while (hasMore) {
        const cursorParam = nextCursor
          ? `&cursor=${encodeURIComponent(nextCursor)}`
          : "";
        const pullData = await api
          .get(
            `sync?since=${pullSince}&scope=${scope}${cursorParam}${versionsParam}`,
          )
          .json<SyncPullResponse>();

        // 113: `data` may be {} or omitted; still honor invalidate／pagination.
        const pageData: ServerSyncData =
          pullData?.data && typeof pullData.data === "object"
            ? { ...pullData.data }
            : {};
        const sawPage =
          pullData != null &&
          (Object.hasOwn(pullData, "data") ||
            Object.hasOwn(pullData, "invalidate") ||
            Object.hasOwn(pullData, "timestamp"));

        if (!sawPage) {
          hasMore = false;
          break;
        }

        hasMore = !!pullData.has_more;
        nextCursor = pullData.next_cursor || null;
        pageData.next_cursor = nextCursor;

        if (Object.hasOwn(pullData, "invalidate")) {
          sawInvalidateField = true;
          for (const d of parseSyncInvalidateList(pullData.invalidate)) {
            invalidateAcc.add(d);
          }
        }

        if (Object.hasOwn(pullData, "versions")) {
          const incoming = parseSyncDomainVersions(pullData.versions);
          if (Object.keys(incoming).length > 0) {
            const prev = useFinanceStore.getState().sync_domain_versions ?? {};
            useFinanceStore.setState({
              sync_domain_versions: { ...prev, ...incoming },
            });
          }
        }

        storeState.mergeServerData(pageData, pullData.timestamp ?? 0, {
          updateSyncTime: advanceWatermark && !hasMore,
          updateCursor: advanceWatermark,
        });

        if (advanceWatermark && !hasMore) {
          newServerTime = Math.max(newServerTime, pullData.timestamp ?? 0);
        }
      }
    } catch (e) {
      console.warn("Pull sync failed:", e);
      throw e;
    }
  }

  if (includesPersonalScope(scope)) {
    await applyDueSchedules();
  }

  storeState = useFinanceStore.getState();
  const pushSince = lastSync;
  const wantPersonal = includesPersonalScope(scope);
  const wantLedgers = includesLedgersScope(scope);

  const localChanges = {
    banks: wantPersonal
      ? (storeState.banks || []).filter((b) => b.updated_at > pushSince)
      : [],
    fundingLocations: wantPersonal
      ? (storeState.fundingLocations || []).filter(
          (f) => f.updated_at > pushSince,
        )
      : [],
    tankTypes: wantPersonal
      ? (storeState.tankTypes || []).filter((d) => d.updated_at > pushSince)
      : [],
    groups: wantPersonal
      ? storeState.groups.filter((g) => g.updated_at > pushSince)
      : [],
    categories: wantPersonal
      ? storeState.categories.filter((c) => c.updated_at > pushSince)
      : [],
    ledgerCategoryTemplates: wantPersonal
      ? (storeState.ledgerCategoryTemplates || []).filter(
          (t) => t.updated_at > pushSince,
        )
      : [],
    transactions: wantPersonal
      ? storeState.transactions.filter((tx) => tx.updated_at > pushSince)
      : [],
    schedules: wantPersonal
      ? storeState.schedules
          .filter((s) => s.updated_at > pushSince)
          .map((s) => {
            const utc = scheduleDatesToUtcPayload(s);
            return {
              ...s,
              timezone: utc.timezone,
              start_date: utc.start_date,
              end_date: utc.end_date,
              startDate: utc.start_date,
              endDate: utc.end_date,
            };
          })
      : [],
    loans: wantPersonal
      ? (storeState.loans || []).filter((l) => l.updated_at > pushSince)
      : [],
    loanRatePeriods: wantPersonal
      ? (storeState.loanRatePeriods || []).filter(
          (p) => p.updated_at > pushSince,
        )
      : [],
    instruments: wantPersonal
      ? (storeState.instruments || []).filter((i) => i.updated_at > pushSince)
      : [],
    positions: wantPersonal
      ? (storeState.positions || []).filter((p) => p.updated_at > pushSince)
      : [],
    bankBillPayments: wantPersonal
      ? (storeState.bankBillPayments || []).filter(
          (p) => p.updated_at > pushSince,
        )
      : [],
    retirementPlans: wantPersonal
      ? (storeState.retirementPlans || []).filter(
          (p) => p.updated_at > pushSince,
        )
      : [],
    retirementExternalAssets: wantPersonal
      ? (storeState.retirementExternalAssets || []).filter(
          (a) => a.updated_at > pushSince,
        )
      : [],
    retirementCashflowEvents: wantPersonal
      ? (storeState.retirementCashflowEvents || []).filter(
          (e) => e.updated_at > pushSince,
        )
      : [],
    ledgers: wantLedgers
      ? (storeState.ledgers || []).filter(
          (t) =>
            t.updated_at > pushSince &&
            (canManageLedger(
              storeState.ledgerMembers,
              t.id,
              userId,
              t.owner_user_id,
            ) ||
              canEditLedger(
                storeState.ledgerMembers,
                t.id,
                userId,
                t.owner_user_id,
                t.sharing_paused,
                t.status,
              )),
        )
      : [],
    ledgerCategories: wantLedgers
      ? (storeState.ledgerCategories || []).filter((c) => {
          if (c.updated_at <= pushSince) return false;
          const ledger = (storeState.ledgers || []).find(
            (t) => t.id === c.ledger_id,
          );
          if (isLedgerStatusClosed(ledger?.status)) return false;
          return canManageLedger(
            storeState.ledgerMembers,
            c.ledger_id,
            userId,
            ledger?.owner_user_id,
          );
        })
      : [],
    ledgerExpenses: wantLedgers
      ? (storeState.ledgerExpenses || []).filter((e) => {
          if (e.updated_at <= pushSince) return false;
          const ledger = (storeState.ledgers || []).find(
            (t) => t.id === e.ledger_id,
          );
          return canEditLedger(
            storeState.ledgerMembers,
            e.ledger_id,
            userId,
            ledger?.owner_user_id,
            ledger?.sharing_paused,
            ledger?.status,
          );
        })
      : [],
    portfolioBooks: wantLedgers
      ? (storeState.portfolioBooks || []).filter(
          (b) => b.updated_at > pushSince,
        )
      : [],
    portfolioCapitalEvents: wantLedgers
      ? (storeState.portfolioCapitalEvents || []).filter(
          (e) => e.updated_at > pushSince,
        )
      : [],
  };

  const hasChanges =
    localChanges.banks.length > 0 ||
    localChanges.fundingLocations.length > 0 ||
    localChanges.tankTypes.length > 0 ||
    localChanges.groups.length > 0 ||
    localChanges.categories.length > 0 ||
    localChanges.ledgerCategoryTemplates.length > 0 ||
    localChanges.transactions.length > 0 ||
    localChanges.schedules.length > 0 ||
    localChanges.loans.length > 0 ||
    localChanges.loanRatePeriods.length > 0 ||
    localChanges.instruments.length > 0 ||
    localChanges.positions.length > 0 ||
    localChanges.bankBillPayments.length > 0 ||
    localChanges.retirementPlans.length > 0 ||
    localChanges.retirementExternalAssets.length > 0 ||
    localChanges.retirementCashflowEvents.length > 0 ||
    localChanges.ledgers.length > 0 ||
    localChanges.ledgerCategories.length > 0 ||
    localChanges.ledgerExpenses.length > 0 ||
    localChanges.portfolioBooks.length > 0 ||
    localChanges.portfolioCapitalEvents.length > 0;

  const maxOutboundUpdatedAt = (() => {
    let max = 0;
    for (const rows of Object.values(localChanges)) {
      for (const row of rows as { updated_at?: number }[]) {
        const u = Number(row?.updated_at) || 0;
        if (u > max) max = u;
      }
    }
    return max;
  })();

  let pushSucceeded = false;
  if (!skipPush && hasChanges) {
    const outbound = filterOutboundChanges(
      localChanges as unknown as Record<string, unknown>,
    );
    if (outbound.skipped > 0) {
      console.warn("sync outbound skipped invalid rows", outbound.skipped);
    }
    const pushRes = await api
      .post(`sync?scope=${scope}`, {
        json: {
          client_timestamp: Date.now(),
          changes: outbound.changes,
        },
      })
      .json<SyncPushResponse>();

    if (pushRes?.success) {
      pushSucceeded = true;
      if (advanceWatermark) {
        newServerTime = Math.max(newServerTime, pushRes.server_timestamp ?? 0);
        useFinanceStore.setState({ last_sync_time: newServerTime });
      }
      // Pull invalidate was computed before this push; union domains implied by
      // outbound so stats／funding／transactions refetch (net-worth, list, …).
      // 112 skipPull: no pull field — still emit outbound domains for settle.
      if (sawInvalidateField || skipPull) {
        for (const d of domainsFromOutboundChanges(
          localChanges as unknown as Record<string, readonly unknown[]>,
        )) {
          invalidateAcc.add(d);
        }
      }
      const snap = pushRes.funding_locations_balances;
      if (Array.isArray(snap) && snap.length > 0) {
        const byId = new Map(
          snap.map((r: { id: string; balance: number; updated_at: number }) => [
            r.id,
            r,
          ]),
        );
        const locs = useFinanceStore.getState().fundingLocations || [];
        useFinanceStore.setState({
          fundingLocations: locs.map((f) => {
            const row = byId.get(f.id);
            if (!row) return f;
            return {
              ...f,
              balance: row.balance,
              // Server ledger snap is authoritative after reconcile.
              updated_at: row.updated_at,
            };
          }),
        });
      }
      const pausedRejects = Array.isArray(pushRes.rejected)
        ? pushRes.rejected.filter(
            (r: { reason?: string }) => r.reason === "sharing paused",
          )
        : [];
      if (pausedRejects.length > 0) {
        console.warn("sync rejected: sharing paused", pausedRejects);
        window.alert("帳本已暫停共編，僅擁有者可修改。");
      }
    }
  } else if (advanceWatermark && newServerTime > lastSync) {
    useFinanceStore.setState({ last_sync_time: newServerTime });
  }

  // P4: pull watermark is server pull time, but applyDueSchedules / local writes
  // in this same cycle can push rows with newer updated_at (client clock). Advance
  // past those only after a successful push so the next invalidate probes do not
  // re-fire forever (instruments+portfolio loop).
  if (advanceWatermark) {
    const current = useFinanceStore.getState().last_sync_time || 0;
    const next = saneSyncWatermark(
      pushSucceeded
        ? Math.max(current, newServerTime, maxOutboundUpdatedAt)
        : Math.max(current, newServerTime),
    );
    if (next > current) {
      useFinanceStore.setState({ last_sync_time: next });
    }
  }

  // 096: do not rebuild balances from incomplete local cash after slim pull.
  // Trust fundingLocations from server / write-path deltas.

  return {
    serverTime: pushSucceeded
      ? Math.max(newServerTime, maxOutboundUpdatedAt)
      : newServerTime,
    // skipPull: present invalidate (possibly []) so settle does not scope-wipe.
    invalidate: sawInvalidateField || skipPull ? [...invalidateAcc] : undefined,
  };
}

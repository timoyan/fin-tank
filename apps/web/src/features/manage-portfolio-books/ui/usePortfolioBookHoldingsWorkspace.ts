import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import {
  useMergedBookCapitalEvents,
  useMergedPortfolioHoldings,
  useSharedReadsEnabled,
} from "@/shared/lib/useSharedReadQuery";
import { isFundNavStale } from "@/shared/model/finance/fundNavSync";
import {
  getBookHoldingsSummary,
  getBookPositionViews,
} from "@/shared/model/finance/portfolioBookHoldings";
import { useFinanceStore } from "@/shared/model/finance/store";
import type {
  Instrument,
  PortfolioAssetClass,
  PortfolioBookInstrument,
  PortfolioBookTradeKind,
} from "@/shared/model/finance/types";
import {
  fetchFundNav,
  syncInstrumentsNav,
} from "@/shared/sync/fundNavAutoSync";

export type AssetClassFilter = "all" | PortfolioAssetClass;

export type HoldingsDialogState =
  | { type: "none" }
  | { type: "addInstrument" }
  | { type: "editInstrument"; instrumentId: string }
  | { type: "trade"; instrumentId: string; kind: PortfolioBookTradeKind }
  | { type: "price"; instrumentId: string }
  | { type: "source"; instrumentId: string }
  | { type: "detail"; instrumentId: string };

const SYNC_COOLDOWN_MS = 10_000;

function toNavAdapter(i: PortfolioBookInstrument): Instrument {
  return {
    id: i.id,
    symbol: i.symbol,
    name: i.name,
    currency: i.currency,
    asset_class: i.asset_class,
    last_price: i.last_price,
    last_price_at: i.last_price_at,
    data_source_provider: i.data_source_provider,
    data_source_code: i.data_source_code,
    last_synced_nav_date: i.last_synced_nav_date,
    updated_at: i.updated_at,
    is_deleted: i.is_deleted,
  };
}

export function usePortfolioBookHoldingsWorkspace(opts: {
  bookId: string;
  bookCurrency: "TWD" | "USD";
  canEdit: boolean;
  userId?: string | null;
}) {
  const { bookId, bookCurrency, canEdit, userId } = opts;
  const { t } = useTranslation("portfolioBooks");

  const {
    storeInstruments,
    storePositions,
    storeTrades,
    storeCapitalEvents,
    rates,
    addPortfolioInstrument,
    updatePortfolioInstrument,
    deletePortfolioInstrument,
    updatePortfolioInstrumentPrice,
    updatePortfolioInstrumentDataSource,
    recordPortfolioTrade,
    updatePortfolioTrade,
    deletePortfolioTrade,
  } = useFinanceStore(
    useShallow((s) => ({
      storeInstruments: s.portfolioInstruments || [],
      storePositions: s.portfolioPositions || [],
      storeTrades: s.portfolioTrades || [],
      storeCapitalEvents: s.portfolioCapitalEvents || [],
      rates: s.rates?.rates || { TWD: 1 },
      addPortfolioInstrument: s.addPortfolioInstrument,
      updatePortfolioInstrument: s.updatePortfolioInstrument,
      deletePortfolioInstrument: s.deletePortfolioInstrument,
      updatePortfolioInstrumentPrice: s.updatePortfolioInstrumentPrice,
      updatePortfolioInstrumentDataSource:
        s.updatePortfolioInstrumentDataSource,
      recordPortfolioTrade: s.recordPortfolioTrade,
      updatePortfolioTrade: s.updatePortfolioTrade,
      deletePortfolioTrade: s.deletePortfolioTrade,
    })),
  );

  const sharedReadsEnabled = useSharedReadsEnabled(userId != null);
  const holdingsQuery = useMergedPortfolioHoldings({
    bookId,
    storeInstruments,
    storePositions,
    storeTrades,
    enabled: sharedReadsEnabled,
  });
  const capitalEventsQuery = useMergedBookCapitalEvents(
    storeCapitalEvents,
    bookId,
    sharedReadsEnabled,
  );

  const [assetFilter, setAssetFilter] = useState<AssetClassFilter>("all");
  const [dialog, setDialog] = useState<HoldingsDialogState>({ type: "none" });
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [syncingIds, setSyncingIds] = useState<string[]>([]);
  const lastSyncAtRef = useRef<number>(0);
  const autoSyncedBookRef = useRef<string | null>(null);

  const { instruments, positions, trades } = holdingsQuery.value;

  const allViews = useMemo(
    () =>
      getBookPositionViews({
        bookId,
        bookCurrency,
        instruments,
        positions,
        trades,
        rates,
      }),
    [bookId, bookCurrency, instruments, positions, trades, rates],
  );

  const summary = useMemo(
    () =>
      getBookHoldingsSummary({
        bookId,
        bookCurrency,
        views: allViews,
        capitalEvents: capitalEventsQuery.value,
        rates,
      }),
    [bookId, bookCurrency, allViews, capitalEventsQuery.value, rates],
  );

  const filteredViews = useMemo(
    () =>
      assetFilter === "all"
        ? allViews
        : allViews.filter((v) => v.instrument.asset_class === assetFilter),
    [allViews, assetFilter],
  );

  const activeViews = useMemo(
    () => filteredViews.filter((v) => v.quantity > 0),
    [filteredViews],
  );
  const zeroViews = useMemo(
    () => filteredViews.filter((v) => v.quantity <= 0),
    [filteredViews],
  );

  const runPriceSync = useCallback(
    async (targetIds: string[], isAuto = false) => {
      if (!canEdit) return;
      const now = Date.now();
      if (!isAuto && now - lastSyncAtRef.current < SYNC_COOLDOWN_MS) {
        setStatusMsg(t("holdings.syncCooldown"));
        return;
      }
      const linked = instruments.filter(
        (i) =>
          i.is_deleted !== 1 &&
          targetIds.includes(i.id) &&
          Boolean(i.data_source_provider && i.data_source_code),
      );
      if (linked.length === 0) {
        if (!isAuto) setStatusMsg(t("holdings.syncNone"));
        return;
      }
      lastSyncAtRef.current = now;
      setSyncingIds(linked.map((i) => i.id));
      if (!isAuto) {
        setErrorMsg(null);
        setStatusMsg(null);
      }
      try {
        const res = await syncInstrumentsNav(
          linked.map((i) => i.id),
          {
            instruments: linked.map(toNavAdapter),
            fetchFundNav,
            setInstrumentPrice: (id, price, syncedNavDate) => {
              const seed = linked.find((i) => i.id === id) ?? null;
              updatePortfolioInstrumentPrice({
                instrumentId: id,
                price,
                syncedNavDate: syncedNavDate ?? null,
                instrumentSeed: seed,
              });
            },
          },
        );
        if (!isAuto && res.total > 0) {
          setStatusMsg(
            t("holdings.syncDone", {
              updated: res.updated,
              failed: res.failed,
            }),
          );
        }
      } finally {
        setSyncingIds([]);
      }
    },
    [canEdit, instruments, t, updatePortfolioInstrumentPrice],
  );

  // Auto-refresh stale linked instruments once per book open (ONLY when canEdit)
  useEffect(() => {
    if (!canEdit) return;
    if (holdingsQuery.loading) return;
    if (autoSyncedBookRef.current === bookId) return;
    const now = Date.now();
    const staleIds = instruments
      .filter(
        (i) =>
          i.is_deleted !== 1 &&
          i.data_source_provider &&
          i.data_source_code &&
          isFundNavStale(i.last_synced_nav_date, now),
      )
      .map((i) => i.id);
    if (staleIds.length === 0) return;
    autoSyncedBookRef.current = bookId;
    void runPriceSync(staleIds, true);
  }, [bookId, canEdit, holdingsQuery.loading, instruments, runPriceSync]);

  const activeInstrument = useMemo(() => {
    if (!("instrumentId" in dialog)) return null;
    return (
      instruments.find(
        (i) => i.id === dialog.instrumentId && i.is_deleted !== 1,
      ) ?? null
    );
  }, [dialog, instruments]);

  const activeInstrumentTrades = useMemo(() => {
    if (!activeInstrument) return [];
    return trades
      .filter(
        (tr) =>
          tr.book_id === bookId &&
          tr.instrument_id === activeInstrument.id &&
          tr.is_deleted !== 1,
      )
      .slice()
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        if (a.updated_at !== b.updated_at) return b.updated_at - a.updated_at;
        return b.id.localeCompare(a.id);
      });
  }, [activeInstrument, bookId, trades]);

  const linkedCount = useMemo(
    () =>
      instruments.filter(
        (i) =>
          i.is_deleted !== 1 &&
          Boolean(i.data_source_provider && i.data_source_code),
      ).length,
    [instruments],
  );

  return {
    loading: holdingsQuery.loading,
    loadError: holdingsQuery.error,
    instruments,
    trades,
    allViews,
    activeViews,
    zeroViews,
    summary,
    assetFilter,
    setAssetFilter,
    dialog,
    setDialog,
    activeInstrument,
    activeInstrumentTrades,
    statusMsg,
    setStatusMsg,
    errorMsg,
    setErrorMsg,
    syncingIds,
    linkedCount,
    runPriceSync,
    addPortfolioInstrument,
    updatePortfolioInstrument,
    deletePortfolioInstrument,
    updatePortfolioInstrumentPrice,
    updatePortfolioInstrumentDataSource,
    recordPortfolioTrade,
    updatePortfolioTrade,
    deletePortfolioTrade,
  };
}

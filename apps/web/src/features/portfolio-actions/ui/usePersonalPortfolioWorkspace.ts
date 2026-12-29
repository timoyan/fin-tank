import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import {
  buildFundingSelectGroups,
  listInvestmentFunding,
} from "@/entities/bank";
import { fetchFundNav } from "@/shared/api/fundNav";
import { formatMoney } from "@/shared/lib/formatMoney";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import {
  readHiddenInstrumentIds,
  writeHiddenInstrumentIds,
} from "@/shared/lib/portfolioHiddenIds";
import {
  useMergedBanks,
  useMergedCategoryCatalog,
  useMergedFundingLocations,
} from "@/shared/lib/usePersonalCatalogQuery";
import {
  useMergedInstruments,
  useMergedPositions,
} from "@/shared/lib/usePersonalDomainQuery";
import {
  isAllowedDataSourceProviderForInstrument,
  isFundNavStale,
  isInstrumentPriceSyncable,
  isStockPriceProvider,
  type PriceDataSourceProvider,
  validateFundNavResult,
} from "@/shared/model/finance/fundNavSync";
import {
  AUTO_DIVIDEND_CATEGORY_VALUE,
  getPositionViews,
  normalizeInstrument,
  pickDefaultDividendCategoryId,
} from "@/shared/model/finance/portfolio";
import { normalizePortfolioAssetClass } from "@/shared/model/finance/portfolioBooks";
import { useFinanceStore } from "@/shared/model/finance/store";
import type {
  Instrument,
  PortfolioAssetClass,
  PositionView,
} from "@/shared/model/finance/types";
import { syncInstrumentsNav } from "@/shared/sync/fundNavAutoSync";
import type { AssetFilter, DialogMode } from "./personalPortfolioStyles";

const SYNC_COOLDOWN_MS = 60_000;

/** 個人投資持倉工作區：狀態、對話、買賣／淨值編排 */
export function usePersonalPortfolioWorkspace() {
  const { t } = useTranslation("portfolio");
  const slice = useFinanceStore(
    useShallow((s) => ({
      storeInstruments: s.instruments || [],
      storePositions: s.positions || [],
      storeBanks: s.banks || [],
      storeFundingLocations: s.fundingLocations || [],
      tankTypes: s.tankTypes || [],
      storeCategories: s.categories || [],
      storeGroups: s.groups || [],
    })),
  );
  const catalogEnabled = usePersonalReadsEnabled();
  const {
    value: instruments,
    error: instrumentsError,
    loading: instrumentsLoading,
  } = useMergedInstruments(slice.storeInstruments, catalogEnabled);
  const {
    value: positions,
    error: positionsError,
    loading: positionsLoading,
  } = useMergedPositions(slice.storePositions, catalogEnabled);
  const { value: banks, loading: banksLoading } = useMergedBanks(
    slice.storeBanks,
    catalogEnabled,
  );
  const { value: fundingLocations, loading: fundingLoading } =
    useMergedFundingLocations(slice.storeFundingLocations, catalogEnabled);
  const {
    value: { categories, groups },
    loading: categoriesLoading,
  } = useMergedCategoryCatalog(
    slice.storeGroups,
    slice.storeCategories,
    catalogEnabled,
  );
  const sectionLoading =
    instrumentsLoading ||
    positionsLoading ||
    banksLoading ||
    fundingLoading ||
    categoriesLoading;
  const loadError = instrumentsError ?? positionsError;
  const upsertInstrument = useFinanceStore((s) => s.upsertInstrument);
  const deleteInstrument = useFinanceStore((s) => s.deleteInstrument);
  const setInstrumentPrice = useFinanceStore((s) => s.setInstrumentPrice);
  const buyPosition = useFinanceStore((s) => s.buyPosition);
  const sellPosition = useFinanceStore((s) => s.sellPosition);
  const recordDividend = useFinanceStore((s) => s.recordDividend);
  const ensureDefaultDividendCategory = useFinanceStore(
    (s) => s.ensureDefaultDividendCategory,
  );
  const linkInstrumentDataSource = useFinanceStore(
    (s) => s.linkInstrumentDataSource,
  );
  const unlinkInstrumentDataSource = useFinanceStore(
    (s) => s.unlinkInstrumentDataSource,
  );

  const views = useMemo(
    () =>
      getPositionViews({
        ...useFinanceStore.getState(),
        instruments,
        positions,
      }),
    [instruments, positions],
  );

  const cashTanks = useMemo(
    () => listInvestmentFunding(fundingLocations),
    [fundingLocations],
  );
  const cashTankOpts = useMemo(
    () =>
      buildFundingSelectGroups(cashTanks, banks).flatMap((g) =>
        g.options.map((o) => ({
          value: o.value,
          label: `${g.label} · ${o.label}`,
        })),
      ),
    [cashTanks, banks],
  );
  const incomeCats = categories.filter(
    (c) => c.is_deleted !== 1 && c.type === "income",
  );
  const expenseCats = categories.filter(
    (c) => c.is_deleted !== 1 && c.type === "expense",
  );
  const defaultDividendCategoryId = useMemo(
    () => pickDefaultDividendCategoryId(categories, groups),
    [categories, groups],
  );

  const [assetFilter, setAssetFilter] = useState<AssetFilter>("all");
  const [hiddenIds, setHiddenIds] = useState(readHiddenInstrumentIds);
  const [showHidden, setShowHidden] = useState(false);
  const toggleInstrumentHidden = (id: string) => {
    setHiddenIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };
  useEffect(() => {
    writeHiddenInstrumentIds(hiddenIds);
  }, [hiddenIds]);
  useEffect(() => {
    if (
      !catalogEnabled ||
      instrumentsLoading ||
      instrumentsError ||
      instruments.length === 0
    )
      return;
    const live = new Set(
      instruments.filter((i) => i.is_deleted !== 1).map((i) => i.id),
    );
    setHiddenIds((prev) => {
      const next = prev.filter((id) => live.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [catalogEnabled, instruments, instrumentsLoading, instrumentsError]);
  const inFilter = useMemo(() => {
    return views.filter((v) => {
      const cls = normalizePortfolioAssetClass(v.instrument.asset_class);
      return assetFilter === "all" || cls === assetFilter;
    });
  }, [views, assetFilter]);
  const filteredViews = useMemo(
    () => inFilter.filter((v) => !hiddenIds.includes(v.instrument.id)),
    [inFilter, hiddenIds],
  );
  const hiddenViews = useMemo(
    () => inFilter.filter((v) => hiddenIds.includes(v.instrument.id)),
    [inFilter, hiddenIds],
  );
  useEffect(() => {
    if (showHidden && hiddenViews.length === 0) setShowHidden(false);
  }, [showHidden, hiddenViews.length]);

  const unboughtInstruments = useMemo(() => {
    const heldIds = new Set(
      positions.filter((p) => p.is_deleted !== 1).map((p) => p.instrument_id),
    );
    return instruments.filter(
      (i) =>
        i.is_deleted !== 1 &&
        !heldIds.has(i.id) &&
        (assetFilter === "all" ||
          normalizePortfolioAssetClass(i.asset_class) === assetFilter),
    );
  }, [instruments, positions, assetFilter]);

  const [dialog, setDialog] = useState<DialogMode>(null);
  const [active, setActive] = useState<PositionView | null>(null);
  const [targetInstrument, setTargetInstrument] = useState<Instrument | null>(
    null,
  );
  const [detailOpen, setDetailOpen] = useState(false);

  const [dialogError, setDialogError] = useState<string | null>(null);
  const [dialogSyncState, setDialogSyncState] = useState<{
    message: string | null;
    cooldown: boolean;
  }>({ message: null, cooldown: false });
  const [syncAllState, setSyncAllState] = useState<{
    running: boolean;
    cooldown: boolean;
    message: string | null;
    tone: "success" | "warning" | "error" | null;
  }>({ running: false, cooldown: false, message: null, tone: null });

  const mountedRef = useRef(true);
  const dialogCooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const syncAllFlightRef = useRef(false);
  const syncAllCooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (dialogCooldownTimerRef.current) {
        clearTimeout(dialogCooldownTimerRef.current);
        dialogCooldownTimerRef.current = null;
      }
      if (syncAllCooldownTimerRef.current) {
        clearTimeout(syncAllCooldownTimerRef.current);
        syncAllCooldownTimerRef.current = null;
      }
    };
  }, []);

  const syncableLinkedIds = useMemo(
    () =>
      instruments
        .filter(
          (i) =>
            i.is_deleted !== 1 &&
            !hiddenIds.includes(i.id) &&
            isInstrumentPriceSyncable(i) &&
            Boolean(
              i.data_source_provider &&
                isAllowedDataSourceProviderForInstrument(
                  i,
                  i.data_source_provider,
                ) &&
                i.data_source_code,
            ),
        )
        .map((i) => i.id),
    [instruments, hiddenIds],
  );

  const activeInstrument = useMemo(() => {
    const id = active?.instrument_id ?? targetInstrument?.id;
    return (
      instruments.find((i) => i.id === id) ||
      active?.instrument ||
      targetInstrument ||
      null
    );
  }, [instruments, active, targetInstrument]);

  const visibleFundKey = useMemo(
    () =>
      instruments
        .filter(
          (i) =>
            i.is_deleted !== 1 &&
            isInstrumentPriceSyncable(i) &&
            !hiddenIds.includes(i.id),
        )
        .map((i) => i.id)
        .sort()
        .join("\0"),
    [instruments, hiddenIds],
  );
  const instrumentsRef = useRef(instruments);
  instrumentsRef.current = instruments;
  const seenFundKey = useRef<string | null>(null);
  const navSyncFlight = useRef(false);
  const pendingFundIds = useRef<string[]>([]);
  // 只在基金從隱藏變成顯示（含第一次出現）時同步過期淨值。
  // 上一輪還沒回來的新顯示基金放進 pending，結束後補跑。
  useEffect(() => {
    const prev = seenFundKey.current;
    seenFundKey.current = visibleFundKey;
    const nextIds = visibleFundKey ? visibleFundKey.split("\0") : [];
    const targetIds =
      prev === null
        ? nextIds
        : nextIds.filter((id) => !prev.split("\0").includes(id));
    const run = (ids: string[]) => {
      const visibleNow = new Set(
        seenFundKey.current ? seenFundKey.current.split("\0") : [],
      );
      const stillVisible = ids.filter((id) => visibleNow.has(id));
      if (stillVisible.length === 0) return;
      const list = instrumentsRef.current;
      const want = new Set(stillVisible);
      const staleIds = list
        .filter(
          (i) =>
            want.has(i.id) &&
            i.is_deleted !== 1 &&
            isInstrumentPriceSyncable(i) &&
            i.data_source_provider &&
            isAllowedDataSourceProviderForInstrument(
              i,
              i.data_source_provider,
            ) &&
            i.data_source_code &&
            isFundNavStale(i.last_synced_nav_date ?? null, Date.now()),
        )
        .map((i) => i.id);
      if (staleIds.length === 0) return;
      navSyncFlight.current = true;
      void syncInstrumentsNav(staleIds, {
        instruments: list,
        fetchFundNav,
        setInstrumentPrice,
      }).finally(() => {
        navSyncFlight.current = false;
        const queued = pendingFundIds.current;
        pendingFundIds.current = [];
        if (queued.length > 0) run(queued);
      });
    };
    if (targetIds.length === 0) return;
    if (navSyncFlight.current) {
      pendingFundIds.current = [
        ...new Set([...pendingFundIds.current, ...targetIds]),
      ];
      return;
    }
    run(targetIds);
  }, [visibleFundKey, setInstrumentPrice]);

  const openAdd = () => {
    setDetailOpen(false);
    setTargetInstrument(null);
    setDialog("add");
  };

  const openBuy = (v?: PositionView) => {
    setDetailOpen(false);
    setTargetInstrument(null);
    setActive(v || null);
    setDialog("buy");
  };

  const openSell = (v: PositionView) => {
    setDetailOpen(false);
    setTargetInstrument(null);
    setActive(v);
    setDialog("sell");
  };

  const openDividend = (v: PositionView) => {
    setDetailOpen(false);
    setTargetInstrument(null);
    setActive(v);
    setDialog("dividend");
  };

  const openPrice = (v: PositionView) => {
    setDetailOpen(false);
    setTargetInstrument(null);
    setActive(v);
    setDialog("price");
  };

  const resetDialogSync = () => {
    if (dialogCooldownTimerRef.current) {
      clearTimeout(dialogCooldownTimerRef.current);
      dialogCooldownTimerRef.current = null;
    }
    setDialogSyncState({ message: null, cooldown: false });
  };

  const startDialogCooldown = () => {
    if (dialogCooldownTimerRef.current) {
      clearTimeout(dialogCooldownTimerRef.current);
    }
    setDialogSyncState((prev) => ({ ...prev, cooldown: true }));
    dialogCooldownTimerRef.current = setTimeout(() => {
      dialogCooldownTimerRef.current = null;
      if (!mountedRef.current) return;
      setDialogSyncState((prev) => ({ ...prev, cooldown: false }));
    }, SYNC_COOLDOWN_MS);
  };

  const startSyncAllCooldown = () => {
    if (syncAllCooldownTimerRef.current) {
      clearTimeout(syncAllCooldownTimerRef.current);
    }
    syncAllCooldownTimerRef.current = setTimeout(() => {
      syncAllCooldownTimerRef.current = null;
      if (!mountedRef.current) return;
      setSyncAllState((prev) => ({ ...prev, cooldown: false }));
    }, SYNC_COOLDOWN_MS);
  };

  const openDataSource = (v: PositionView) => {
    setDetailOpen(false);
    setTargetInstrument(null);
    setActive(v);
    setDialogError(null);
    resetDialogSync();
    setDialog("dataSource");
  };

  const openDetail = (v: PositionView) => {
    setDialog(null);
    setTargetInstrument(null);
    setActive(v);
    setDetailOpen(true);
  };

  const openBuyForInstrument = (inst: Instrument) => {
    setDetailOpen(false);
    setActive(null);
    setTargetInstrument(inst);
    setDialog("buy");
  };

  const openPriceForInstrument = (inst: Instrument) => {
    setDetailOpen(false);
    setActive(null);
    setTargetInstrument(inst);
    setDialog("price");
  };

  const openDataSourceForInstrument = (inst: Instrument) => {
    setDetailOpen(false);
    setActive(null);
    setTargetInstrument(inst);
    setDialogError(null);
    resetDialogSync();
    setDialog("dataSource");
  };

  const openDeleteInstrument = (inst: Instrument) => {
    setDetailOpen(false);
    setActive(null);
    setTargetInstrument(inst);
    setDialogError(null);
    setDialog("deleteInstrument");
  };

  const handleSyncNow = async () => {
    if (!activeInstrument || dialogSyncState.cooldown) return;
    if (hiddenIds.includes(activeInstrument.id)) {
      setDialogSyncState((prev) => ({
        ...prev,
        message: isStockPriceProvider(activeInstrument.data_source_provider)
          ? t("sync.hiddenNoSyncStock")
          : t("sync.hiddenNoSyncFund"),
      }));
      return;
    }
    const provider = activeInstrument.data_source_provider;
    const code = activeInstrument.data_source_code;
    if (!provider || !code) return;
    startDialogCooldown();
    setDialogSyncState((prev) => ({ ...prev, message: null }));
    setDialogError(null);
    const result = await fetchFundNav(provider, code);
    const validated = validateFundNavResult(activeInstrument, result);
    if (validated.ok === false) {
      setDialogError(validated.reason);
      return;
    }
    setInstrumentPrice(
      activeInstrument.id,
      validated.price,
      validated.asOfDate,
      activeInstrument,
    );
    const extra = result.ok && result.fundName ? ` · ${result.fundName}` : "";
    const dateLabel = isStockPriceProvider(provider)
      ? t("sync.dateLabelClose")
      : t("sync.dateLabelNav");
    setDialogSyncState((prev) => ({
      ...prev,
      message: t("sync.updatedOne", {
        price: formatMoney(validated.price, activeInstrument.currency, {
          decimals: true,
        }),
        dateLabel,
        date: validated.asOfDate,
        extra,
      }),
    }));
  };

  const handleSyncAll = async () => {
    if (
      syncAllFlightRef.current ||
      syncAllState.cooldown ||
      syncableLinkedIds.length === 0
    ) {
      return;
    }
    syncAllFlightRef.current = true;
    setSyncAllState({
      running: true,
      cooldown: false,
      message: null,
      tone: null,
    });
    try {
      const { updated, failed } = await syncInstrumentsNav(syncableLinkedIds, {
        instruments: instrumentsRef.current,
        fetchFundNav,
        setInstrumentPrice,
      });
      if (!mountedRef.current) return;
      if (updated > 0 && failed === 0) {
        startSyncAllCooldown();
        setSyncAllState({
          running: false,
          cooldown: true,
          message: t("sync.allSuccess", { count: updated }),
          tone: "success",
        });
      } else if (updated > 0 && failed > 0) {
        startSyncAllCooldown();
        setSyncAllState({
          running: false,
          cooldown: true,
          message: t("sync.allPartial", { updated, failed }),
          tone: "warning",
        });
      } else if (updated === 0 && failed > 0) {
        setSyncAllState({
          running: false,
          cooldown: false,
          message: t("sync.allFailed", { failed }),
          tone: "error",
        });
      } else {
        setSyncAllState({
          running: false,
          cooldown: false,
          message: null,
          tone: null,
        });
      }
    } catch {
      if (mountedRef.current) {
        setSyncAllState({
          running: false,
          cooldown: false,
          message: t("sync.allError"),
          tone: "error",
        });
      }
    } finally {
      syncAllFlightRef.current = false;
    }
  };

  const handleUnlinkDataSource = () => {
    if (!activeInstrument) return;
    unlinkInstrumentDataSource(activeInstrument.id, activeInstrument);
    setDialog(null);
  };

  const handleAddSubmit = (values: {
    symbol: string;
    name: string;
    currency: "TWD" | "USD";
    assetClass: PortfolioAssetClass;
    price: string;
  }) => {
    const { symbol, name, currency, assetClass, price } = values;
    if (!symbol.trim() || !name.trim()) return;
    const now = Date.now();
    upsertInstrument(
      normalizeInstrument({
        id: `inst_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        symbol: symbol.trim(),
        name: name.trim(),
        currency,
        asset_class: assetClass,
        last_price: Number.parseFloat(price) || 0,
        last_price_at: now,
        is_deleted: 0,
      }),
    );
    setDialog(null);
  };

  const handleBuySubmit = (values: {
    instrumentId: string;
    cashTankId: string;
    qty: string;
    amount: string;
  }) => {
    const { instrumentId, cashTankId, qty, amount } = values;
    const q = Number.parseFloat(qty);
    const a = Number.parseFloat(amount);
    if (!instrumentId || !cashTankId || Number.isNaN(q) || Number.isNaN(a))
      return;
    buyPosition({
      instrumentId,
      cashTankId,
      quantity: q,
      amount: a,
      positionSeed: active?.instrument_id === instrumentId ? active : null,
      fundingSeeds: fundingLocations,
    });
    setDialog(null);
  };

  const handleSellSubmit = (values: {
    cashTankId: string;
    qty: string;
    amount: string;
    categoryId: string;
  }) => {
    if (!active) return;
    const { cashTankId, qty, amount, categoryId } = values;
    const q = Number.parseFloat(qty);
    const a = Number.parseFloat(amount);
    if (!cashTankId || !categoryId || Number.isNaN(q) || Number.isNaN(a))
      return;
    sellPosition({
      positionId: active.id,
      cashTankId,
      quantity: q,
      proceeds: a,
      realizedCategoryId: categoryId,
      positionSeed: active,
      fundingSeeds: fundingLocations,
    });
    setDialog(null);
  };

  const handleDividendSubmit = (values: {
    date: string;
    cashTankId: string;
    amount: string;
    categoryId: string;
    description: string;
    reinvest: boolean;
    reinvestQuantity: string;
  }) => {
    if (!active) return;
    const amount = Number.parseFloat(values.amount);
    if (!values.cashTankId || !values.categoryId || !values.date) return;
    if (!Number.isFinite(amount) || amount <= 0) return;
    let reinvestQuantity: number | undefined;
    if (values.reinvest) {
      const rq = Number.parseFloat(values.reinvestQuantity);
      if (!Number.isFinite(rq) || rq <= 0) return;
      reinvestQuantity = rq;
    }
    const categoryId =
      values.categoryId === AUTO_DIVIDEND_CATEGORY_VALUE
        ? ensureDefaultDividendCategory({ groups, categories })
        : values.categoryId;
    recordDividend({
      positionId: active.id,
      cashTankId: values.cashTankId,
      amount,
      categoryId,
      date: values.date,
      description: values.description.trim() || undefined,
      reinvest: values.reinvest,
      reinvestQuantity,
      currency: active.instrument.currency,
      instrumentSeed: activeInstrument,
      positionSeed: active,
      fundingSeeds: fundingLocations,
    });
    setDialog(null);
  };

  const handlePriceSubmit = (price: string) => {
    if (!activeInstrument) return;
    const p = Number.parseFloat(price);
    if (Number.isNaN(p)) return;
    setInstrumentPrice(activeInstrument.id, p, undefined, activeInstrument);
    setDialog(null);
  };

  const handleDeleteInstrumentConfirm = () => {
    if (!activeInstrument) return;
    const err = deleteInstrument(
      activeInstrument.id,
      activeInstrument,
      positions,
    );
    if (err === null) {
      setDialog(null);
      setTargetInstrument(null);
      setDialogError(null);
    } else {
      setDialogError(err);
    }
  };

  const handleDataSourceSubmit = async (values: {
    provider: PriceDataSourceProvider;
    code: string;
  }) => {
    if (!activeInstrument) return;
    const { provider, code } = values;
    setDialogError(null);
    setDialogSyncState((prev) => ({ ...prev, message: null }));
    if (!isAllowedDataSourceProviderForInstrument(activeInstrument, provider)) {
      setDialogError(t("validation.unsupportedProvider"));
      return;
    }
    const result = await fetchFundNav(provider, code);
    const validated = validateFundNavResult(activeInstrument, result);
    if (validated.ok === false) {
      setDialogError(validated.reason);
      return;
    }
    const err = linkInstrumentDataSource(
      activeInstrument.id,
      provider,
      code,
      activeInstrument,
    );
    if (err) {
      setDialogError(err);
      return;
    }
    setInstrumentPrice(
      activeInstrument.id,
      validated.price,
      validated.asOfDate,
      activeInstrument,
    );
    const extra = result.ok && result.fundName ? ` · ${result.fundName}` : "";
    const msgKey = isStockPriceProvider(provider)
      ? "sync.linkedAndUpdatedClose"
      : "sync.linkedAndUpdatedNav";
    setDialogSyncState((prev) => ({
      ...prev,
      message: t(msgKey, {
        price: formatMoney(validated.price, activeInstrument.currency, {
          decimals: true,
        }),
        date: validated.asOfDate,
        extra,
      }),
    }));
    startDialogCooldown();
  };

  return {
    instruments,
    loadError,
    sectionLoading,
    views,
    filteredViews,
    hiddenViews,
    unboughtInstruments,
    hiddenIds,
    showHidden,
    setShowHidden,
    toggleInstrumentHidden,
    assetFilter,
    setAssetFilter,
    cashTanks,
    cashTankOpts,
    incomeCats,
    expenseCats,
    defaultDividendCategoryId,
    dialog,
    setDialog,
    active,
    setActive,
    detailOpen,
    setDetailOpen,
    activeInstrument,
    dataSourceError: dialogError,
    deleteInstrumentError: dialogError,
    syncMessage: dialogSyncState.message,
    syncCooldown: dialogSyncState.cooldown,
    syncableLinkedCount: syncableLinkedIds.length,
    syncAllRunning: syncAllState.running,
    syncAllCooldown: syncAllState.cooldown,
    syncAllMessage: syncAllState.message,
    syncAllTone: syncAllState.tone,
    openAdd,
    openBuy,
    openSell,
    openDividend,
    openPrice,
    openDataSource,
    openDetail,
    openBuyForInstrument,
    openPriceForInstrument,
    openDataSourceForInstrument,
    openDeleteInstrument,
    handleAddSubmit,
    handleBuySubmit,
    handleSellSubmit,
    handleDividendSubmit,
    handlePriceSubmit,
    handleDeleteInstrumentConfirm,
    handleDataSourceSubmit,
    handleUnlinkDataSource,
    handleSyncNow,
    handleSyncAll,
  };
}

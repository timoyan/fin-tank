import { useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/shallow";
import {
  buildFundingSelectGroups,
  listInvestmentFunding,
} from "@/entities/bank";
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
  getPositionViews,
  pickDefaultDividendCategoryId,
} from "@/shared/model/finance/portfolio";
import { normalizePortfolioAssetClass } from "@/shared/model/finance/portfolioBooks";
import { useFinanceStore } from "@/shared/model/finance/store";
import type { AssetFilter } from "../personalPortfolioStyles";

/** 個人投資持倉工作區：store 查詢、衍生視圖、篩選與隱藏狀態 */
export function usePortfolioWorkspaceData() {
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

  return {
    instruments,
    positions,
    fundingLocations,
    categories,
    groups,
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
  };
}

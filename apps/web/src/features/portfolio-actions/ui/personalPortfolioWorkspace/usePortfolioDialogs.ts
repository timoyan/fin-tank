import { useMemo, useState } from "react";
import {
  AUTO_DIVIDEND_CATEGORY_VALUE,
  normalizeInstrument,
} from "@/shared/model/finance/portfolio";
import { useFinanceStore } from "@/shared/model/finance/store";
import type {
  CategoryGroup,
  CategoryItem,
  FundingLocation,
  Instrument,
  PortfolioAssetClass,
  Position,
  PositionView,
} from "@/shared/model/finance/types";
import type { DialogMode } from "../personalPortfolioStyles";

interface UsePortfolioDialogsParams {
  instruments: Instrument[];
  positions: Position[];
  fundingLocations: FundingLocation[];
  categories: CategoryItem[];
  groups: CategoryGroup[];
}

/** 個人投資持倉工作區：對話框狀態、開啟器與買賣/配息/價格/刪除提交處理 */
export function usePortfolioDialogs({
  instruments,
  positions,
  fundingLocations,
  categories,
  groups,
}: UsePortfolioDialogsParams) {
  const upsertInstrument = useFinanceStore((s) => s.upsertInstrument);
  const deleteInstrument = useFinanceStore((s) => s.deleteInstrument);
  const setInstrumentPrice = useFinanceStore((s) => s.setInstrumentPrice);
  const buyPosition = useFinanceStore((s) => s.buyPosition);
  const sellPosition = useFinanceStore((s) => s.sellPosition);
  const recordDividend = useFinanceStore((s) => s.recordDividend);
  const ensureDefaultDividendCategory = useFinanceStore(
    (s) => s.ensureDefaultDividendCategory,
  );
  const unlinkInstrumentDataSource = useFinanceStore(
    (s) => s.unlinkInstrumentDataSource,
  );

  const [dialog, setDialog] = useState<DialogMode>(null);
  const [active, setActive] = useState<PositionView | null>(null);
  const [targetInstrument, setTargetInstrument] = useState<Instrument | null>(
    null,
  );
  const [detailOpen, setDetailOpen] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const activeInstrument = useMemo(() => {
    const id = active?.instrument_id ?? targetInstrument?.id;
    return (
      instruments.find((i) => i.id === id) ||
      active?.instrument ||
      targetInstrument ||
      null
    );
  }, [instruments, active, targetInstrument]);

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

  const openDataSource = (v: PositionView) => {
    setDetailOpen(false);
    setTargetInstrument(null);
    setActive(v);
    setDialogError(null);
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
    setDialog("dataSource");
  };

  const openDeleteInstrument = (inst: Instrument) => {
    setDetailOpen(false);
    setActive(null);
    setTargetInstrument(inst);
    setDialogError(null);
    setDialog("deleteInstrument");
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

  return {
    dialog,
    setDialog,
    active,
    setActive,
    detailOpen,
    setDetailOpen,
    activeInstrument,
    dialogError,
    setDialogError,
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
    handleUnlinkDataSource,
  };
}

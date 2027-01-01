import {
  deletePositionBuy,
  deletePositionDividend,
  editPositionTrade,
} from "@/shared/model/finance/financeActions/personalPortfolioEdits";
import {
  deleteInstrument,
  ensureDefaultDividendCategory,
  linkInstrumentDataSource,
  setInstrumentPrice,
  unlinkInstrumentDataSource,
  upsertInstrument,
} from "@/shared/model/finance/financeActions/personalPortfolioInstruments";
import {
  buyPosition,
  recordDividend,
  sellPosition,
} from "@/shared/model/finance/financeActions/personalPortfolioTrades";
import type {
  FinanceActions,
  StoreGet,
  StoreSet,
} from "@/shared/model/finance/financeActions/types";

export function createPersonalPortfolioActions(
  set: StoreSet,
  get: StoreGet,
): Partial<FinanceActions> {
  return {
    upsertInstrument: (...args) => upsertInstrument(get, set, args),
    deleteInstrument: (...args) => deleteInstrument(get, set, args),
    setInstrumentPrice: (...args) => setInstrumentPrice(get, set, args),
    linkInstrumentDataSource: (...args) =>
      linkInstrumentDataSource(get, set, args),
    unlinkInstrumentDataSource: (...args) =>
      unlinkInstrumentDataSource(get, set, args),
    buyPosition: (input) => buyPosition(get, set, input),
    sellPosition: (input) => sellPosition(get, set, input),
    recordDividend: (input) => recordDividend(get, set, input),
    editPositionTrade: (input) => editPositionTrade(get, set, input),
    deletePositionBuy: (input) => deletePositionBuy(get, set, input),
    deletePositionDividend: (input) => deletePositionDividend(get, set, input),
    ensureDefaultDividendCategory: (...args) =>
      ensureDefaultDividendCategory(get, set, args),
  };
}

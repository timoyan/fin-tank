import currency from "currency.js";
import {
  resolveRow,
  withFundingRow,
} from "@/shared/model/finance/financeActions/seedRow";
import type {
  FinanceActions,
  StoreGet,
  StoreSet,
} from "@/shared/model/finance/financeActions/types";
import {
  applyFundingBalanceTxChange,
  applyFundingBalanceTxCreates,
} from "@/shared/model/finance/fundingBalance";
import {
  allowedDataSourceProvidersForInstrument,
  isAllowedDataSourceProviderForInstrument,
  isValidDataSourceCode,
  normalizeDataSourceCode,
} from "@/shared/model/finance/fundNavSync";
import {
  DEFAULT_DIVIDEND_CATEGORY_ID,
  DEFAULT_INVEST_GROUP_ID,
  normalizeInstrument,
  pickDefaultDividendCategoryId,
} from "@/shared/model/finance/portfolio";
import {
  replayCancelPositionBuy,
  replayPositionTrade,
} from "@/shared/model/finance/positionReplay";
import { todayLocalYmd } from "@/shared/model/finance/scheduleTime";
import type {
  CategoryItem,
  FundingLocation,
  Instrument,
  Position,
  Transaction,
} from "@/shared/model/finance/types";
import { requestSyncOnWrite } from "@/shared/sync/syncOnWrite";

const SUPPORTED_DATA_SOURCE_PROVIDERS = new Set([
  "sitca_fund",
  "tdcc_fund",
  "tw_stock",
  "us_stock",
]);

function mergeFundingSeeds(
  locs: FundingLocation[],
  seeds?: FundingLocation[] | null,
): FundingLocation[] {
  if (!seeds?.length) return locs;
  let out = locs;
  for (const s of seeds) {
    if (s && s.is_deleted !== 1) out = withFundingRow(out, s);
  }
  return out;
}

function upsertInstrumentRow(
  list: Instrument[],
  instrument: Instrument,
): Instrument[] {
  const idx = list.findIndex((i) => i.id === instrument.id);
  if (idx >= 0) {
    const next = list.slice();
    next[idx] = instrument;
    return next;
  }
  return [...list, instrument];
}

// Keep these 6 canonical fields in sync if Position gains new fields.
function toPositionRow(p: Position): Position {
  return {
    id: p.id,
    instrument_id: p.instrument_id,
    quantity: p.quantity,
    cost_basis: p.cost_basis,
    updated_at: p.updated_at,
    is_deleted: p.is_deleted,
  };
}

function upsertPositionRow(list: Position[], position: Position): Position[] {
  const clean = toPositionRow(position);
  const idx = list.findIndex((p) => p.id === clean.id);
  if (idx >= 0) {
    const next = list.slice();
    next[idx] = clean;
    return next;
  }
  return [...list, clean];
}

function upsertTxRow(list: Transaction[], row: Transaction): Transaction[] {
  const idx = list.findIndex((t) => t.id === row.id);
  if (idx >= 0) {
    const next = list.slice();
    next[idx] = row;
    return next;
  }
  return [...list, row];
}

function mergeRowsById<T extends { id: string }>(
  storeRows: T[],
  seedRows?: T[] | null,
): T[] {
  if (!seedRows?.length) return storeRows;
  const byId = new Map(storeRows.map((r) => [r.id, r]));
  for (const r of seedRows) {
    if (r && !byId.has(r.id)) byId.set(r.id, r);
  }
  return [...byId.values()];
}

function upsertRowById<T extends { id: string }>(list: T[], row: T): T[] {
  const idx = list.findIndex((item) => item.id === row.id);
  if (idx >= 0) {
    const next = list.slice();
    next[idx] = row;
    return next;
  }
  return [...list, row];
}

function applySellRealizedUpdates(
  transactions: Transaction[],
  baseTxs: Transaction[],
  sellRealized: { sellId: string; realizedAmount: number }[],
  now: number,
): Transaction[] {
  let next = transactions;
  for (const { sellId, realizedAmount } of sellRealized) {
    if (!sellId.startsWith("sell-")) continue;
    const realizedId = `realized-${sellId.slice("sell-".length)}`;
    const prevRealized =
      baseTxs.find((t) => t.id === realizedId && t.is_deleted !== 1) ?? null;
    if (!prevRealized || prevRealized.amount === realizedAmount) continue;
    next = upsertTxRow(next, {
      ...prevRealized,
      amount: realizedAmount,
      updated_at: now,
    });
  }
  return next;
}

export function createPersonalPortfolioActions(
  set: StoreSet,
  get: StoreGet,
): Partial<FinanceActions> {
  return {
    upsertInstrument: (instrument) => {
      const now = Date.now();
      const list = get().instruments.filter((i) => i.id !== instrument.id);
      list.push(
        normalizeInstrument({
          ...instrument,
          updated_at: now,
        }),
      );
      set({ instruments: list });
      requestSyncOnWrite();
    },

    deleteInstrument: (instrumentId, instrumentSeed, positionsGuard) => {
      const instrument = resolveRow(
        get().instruments,
        instrumentId,
        instrumentSeed,
      );
      if (!instrument || instrument.is_deleted === 1) {
        return "找不到此投資標的";
      }
      const allPositions = mergeRowsById(get().positions, positionsGuard);
      if (
        allPositions.some(
          (p) => p.instrument_id === instrumentId && p.is_deleted !== 1,
        )
      ) {
        return "此標的已有持倉，無法刪除";
      }
      const updated = {
        ...instrument,
        is_deleted: 1,
        updated_at: Date.now(),
      };
      set({
        instruments: upsertInstrumentRow(get().instruments, updated),
      });
      requestSyncOnWrite();
      return null;
    },

    setInstrumentPrice: (
      instrumentId,
      price,
      syncedNavDate,
      instrumentSeed,
    ) => {
      const absPrice = Math.abs(price);
      const current = resolveRow(
        get().instruments,
        instrumentId,
        instrumentSeed,
      );
      if (!current || current.is_deleted === 1) return;
      const navUnchanged =
        syncedNavDate === undefined ||
        current.last_synced_nav_date === syncedNavDate;
      if (current.last_price === absPrice && navUnchanged) {
        return;
      }
      const now = Date.now();
      const updated = {
        ...current,
        last_price: absPrice,
        last_price_at: now,
        ...(syncedNavDate !== undefined
          ? { last_synced_nav_date: syncedNavDate }
          : {}),
        updated_at: now,
      };
      set({
        instruments: upsertInstrumentRow(get().instruments, updated),
      });
      requestSyncOnWrite();
    },

    linkInstrumentDataSource: (
      instrumentId,
      provider,
      code,
      instrumentSeed,
    ) => {
      const instrument = resolveRow(
        get().instruments,
        instrumentId,
        instrumentSeed,
      );
      if (!instrument || instrument.is_deleted === 1) {
        return "找不到此投資標的";
      }
      if (allowedDataSourceProvidersForInstrument(instrument).length === 0) {
        return "目前僅支援基金、台幣台股／ETF 或美元美股／ETF 連結資料來源";
      }
      if (
        !SUPPORTED_DATA_SOURCE_PROVIDERS.has(provider) ||
        !isAllowedDataSourceProviderForInstrument(instrument, provider)
      ) {
        return "不支援的資料來源供應商";
      }
      const trimmedCode = normalizeDataSourceCode(provider, code);
      if (!isValidDataSourceCode(provider, trimmedCode)) {
        return provider === "tw_stock"
          ? "台股／ETF 代號格式錯誤"
          : provider === "us_stock"
            ? "美股／ETF 代號格式錯誤"
            : provider === "tdcc_fund"
              ? "境外基金 ISIN／代碼格式錯誤"
              : "投信公會基金統編／代碼格式錯誤";
      }
      const now = Date.now();
      const updated = {
        ...instrument,
        data_source_provider: provider,
        data_source_code: trimmedCode,
        updated_at: now,
      };
      set({
        instruments: upsertInstrumentRow(get().instruments, updated),
      });
      requestSyncOnWrite();
      return null;
    },

    unlinkInstrumentDataSource: (instrumentId, instrumentSeed) => {
      const instrument = resolveRow(
        get().instruments,
        instrumentId,
        instrumentSeed,
      );
      if (!instrument || instrument.is_deleted === 1) return;
      const now = Date.now();
      const updated = {
        ...instrument,
        data_source_provider: null,
        data_source_code: null,
        last_synced_nav_date: null,
        updated_at: now,
      };
      set({
        instruments: upsertInstrumentRow(get().instruments, updated),
      });
      requestSyncOnWrite();
    },

    buyPosition: (input) => {
      const qty = Math.abs(input.quantity);
      const amount = Math.abs(input.amount);
      if (qty === 0 || amount === 0) return;
      const now = Date.now();
      const today = input.date || new Date().toISOString().split("T")[0];
      if (input.id && get().transactions.some((t) => t.id === input.id)) {
        return;
      }
      const buyId =
        input.id ||
        `buy-${input.instrumentId}-${now}-${Math.random().toString(36).slice(2, 8)}`;
      let position = get().positions.find(
        (p) => p.instrument_id === input.instrumentId && p.is_deleted !== 1,
      );
      if (
        !position &&
        input.positionSeed?.instrument_id === input.instrumentId &&
        input.positionSeed.is_deleted !== 1
      ) {
        position = input.positionSeed;
      }
      if (!position) {
        position = {
          id: input.positionId || `pos_${input.instrumentId}`,
          instrument_id: input.instrumentId,
          quantity: 0,
          cost_basis: 0,
          updated_at: now,
          is_deleted: 0,
        };
      }
      const newQty = currency(position.quantity).add(qty).value;
      const newCost = currency(position.cost_basis).add(amount).value;
      const positions = upsertPositionRow(get().positions, {
        ...position,
        quantity: newQty,
        cost_basis: newCost,
        updated_at: now,
      });

      const buyTx: Transaction = {
        id: buyId,
        date: today,
        category_id: "system-buy",
        amount: -amount,
        source_funding_id: input.cashTankId,
        dest_funding_id: null,
        description: input.description ?? "買入投資",
        currency: "TWD",
        exchange_rate: 1.0,
        updated_at: now,
        is_deleted: 0,
        kind: "buy",
        position_id: position.id,
        quantity: qty,
      };
      const txs = [...get().transactions, buyTx];
      if (input.fee && input.fee > 0 && input.feeCategoryId) {
        const feeId =
          input.feeId ||
          `fee-${position.id}-${now}-${Math.random().toString(36).slice(2, 8)}`;
        if (
          !txs.some((t) => t.id === feeId) &&
          !get().transactions.some((t) => t.id === feeId)
        ) {
          txs.push({
            id: feeId,
            date: today,
            category_id: input.feeCategoryId,
            amount: -Math.abs(input.fee),
            source_funding_id: input.cashTankId,
            dest_funding_id: null,
            description: "投資手續費",
            currency: "TWD",
            exchange_rate: 1.0,
            updated_at: now,
            is_deleted: 0,
            kind: "fee",
            position_id: position.id,
            quantity: null,
          });
        }
      }
      const created = txs.slice(get().transactions.length);
      const state = get();
      const fundingLocations = mergeFundingSeeds(
        state.fundingLocations || [],
        input.fundingSeeds,
      );
      set({
        positions,
        transactions: txs,
        fundingLocations: applyFundingBalanceTxCreates(
          { ...state, fundingLocations },
          created,
          now,
        ),
      });
      requestSyncOnWrite();
    },

    sellPosition: (input) => {
      const qty = Math.abs(input.quantity);
      const proceeds = Math.abs(input.proceeds);
      if (qty === 0 || proceeds === 0) return;
      const position = resolveRow(
        get().positions,
        input.positionId,
        input.positionSeed,
      );
      if (!position || position.is_deleted === 1 || position.quantity < qty) {
        return;
      }
      const now = Date.now();
      const today = input.date || new Date().toISOString().split("T")[0];
      const costReleased = currency(position.cost_basis)
        .multiply(qty)
        .divide(position.quantity).value;
      const realized = currency(proceeds).subtract(costReleased).value;
      const newQty = currency(position.quantity).subtract(qty).value;
      const newCost = currency(position.cost_basis).subtract(
        costReleased,
      ).value;

      const updatedPosition = {
        ...position,
        quantity: newQty,
        cost_basis: Math.max(0, newCost),
        updated_at: now,
      };
      const positions = upsertPositionRow(get().positions, updatedPosition);

      const sellTx: Transaction = {
        id: `sell-${position.id}-${now}`,
        date: today,
        category_id: "system-sell",
        amount: proceeds,
        source_funding_id: input.cashTankId,
        dest_funding_id: null,
        description: input.description ?? "賣出投資",
        currency: "TWD",
        exchange_rate: 1.0,
        updated_at: now,
        is_deleted: 0,
        kind: "sell",
        position_id: position.id,
        quantity: qty,
      };
      const realizedTx: Transaction = {
        id: `realized-${position.id}-${now}`,
        date: today,
        category_id: input.realizedCategoryId,
        amount: realized,
        source_funding_id: input.cashTankId,
        dest_funding_id: null,
        description: realized >= 0 ? "已實現利益" : "已實現損失",
        currency: "TWD",
        exchange_rate: 1.0,
        updated_at: now,
        is_deleted: 0,
        kind: "realized",
        position_id: position.id,
        quantity: qty,
      };
      const state = get();
      const fundingLocations = mergeFundingSeeds(
        state.fundingLocations || [],
        input.fundingSeeds,
      );
      set({
        positions,
        transactions: [...state.transactions, sellTx, realizedTx],
        fundingLocations: applyFundingBalanceTxCreates(
          { ...state, fundingLocations },
          [sellTx, realizedTx],
          now,
        ),
      });
      requestSyncOnWrite();
    },

    recordDividend: (input) => {
      const amount = Math.abs(input.amount);
      if (!Number.isFinite(amount) || amount === 0) return;
      const position = resolveRow(
        get().positions,
        input.positionId,
        input.positionSeed,
      );
      if (!position || position.is_deleted === 1) return;
      const now = Date.now();
      const today = input.date || todayLocalYmd();
      const inst = resolveRow(
        get().instruments,
        position.instrument_id,
        input.instrumentSeed,
      );
      const txCurrency = input.currency || inst?.currency || "TWD";
      const ratesMap = get().rates?.rates || {};
      const rawRate = ratesMap[txCurrency];
      // 缺乏或無效的非台幣匯率於寫入時鎖定為 1.0，避免後續投影改用即時匯率回算歷史配息
      const exchangeRate =
        txCurrency === "TWD"
          ? 1.0
          : rawRate && Number.isFinite(rawRate) && rawRate > 0
            ? rawRate
            : 1.0;
      const desc = input.description?.trim() || "配息";
      const divTx: Transaction = {
        id: `div-${position.id}-${now}`,
        date: today,
        category_id: input.categoryId,
        amount: amount,
        source_funding_id: input.cashTankId,
        dest_funding_id: null,
        description: desc,
        currency: txCurrency,
        exchange_rate: exchangeRate,
        updated_at: now,
        is_deleted: 0,
        kind: "dividend",
        position_id: position.id,
        quantity: null,
      };

      const fundingLocations = mergeFundingSeeds(
        get().fundingLocations || [],
        input.fundingSeeds,
      );

      if (
        input.reinvest &&
        input.reinvestQuantity &&
        input.reinvestQuantity > 0
      ) {
        const qty = Math.abs(input.reinvestQuantity);
        const newQty = currency(position.quantity).add(qty).value;
        const newCost = currency(position.cost_basis).add(amount).value;
        const buyTx: Transaction = {
          id: `drip-${position.id}-${now}`,
          date: today,
          category_id: "system-buy",
          amount: -amount,
          source_funding_id: input.cashTankId,
          dest_funding_id: null,
          description: "配息再投資",
          currency: txCurrency,
          exchange_rate: exchangeRate,
          updated_at: now,
          is_deleted: 0,
          kind: "buy",
          position_id: position.id,
          quantity: qty,
        };
        const state = get();
        set({
          positions: upsertPositionRow(state.positions, {
            ...position,
            quantity: newQty,
            cost_basis: newCost,
            updated_at: now,
          }),
          transactions: [...state.transactions, divTx, buyTx],
          fundingLocations: applyFundingBalanceTxCreates(
            { ...state, fundingLocations },
            [divTx, buyTx],
            now,
          ),
        });
        requestSyncOnWrite();
        return;
      }

      const state = get();
      set({
        positions: upsertPositionRow(state.positions, position),
        transactions: [...state.transactions, divTx],
        fundingLocations: applyFundingBalanceTxCreates(
          { ...state, fundingLocations },
          [divTx],
          now,
        ),
      });
      requestSyncOnWrite();
    },

    editPositionTrade: (input) => {
      const state = get();
      const baseTxs = mergeRowsById(state.transactions, input.positionTrades);
      const result = replayPositionTrade(baseTxs, input);
      if (!result.ok) {
        return result.error;
      }
      const now = Date.now();
      const editedTx: Transaction = { ...result.editedTx, updated_at: now };
      let transactions = upsertTxRow(state.transactions, editedTx);

      let nextRealized: Transaction | null = null;
      if (editedTx.kind === "sell" && editedTx.id.startsWith("sell-")) {
        const realizedId = `realized-${editedTx.id.slice("sell-".length)}`;
        const prevRealized =
          baseTxs.find((t) => t.id === realizedId && t.is_deleted !== 1) ??
          null;
        if (prevRealized) {
          nextRealized = {
            ...prevRealized,
            amount: result.realizedAmount ?? prevRealized.amount,
            category_id: input.realizedCategoryId ?? prevRealized.category_id,
            updated_at: now,
          };
          transactions = upsertTxRow(transactions, nextRealized);
        }
      }

      const positionBase = resolveRow(
        state.positions,
        editedTx.position_id || "",
        input.positionSeed,
      );
      const positions = positionBase
        ? upsertPositionRow(state.positions, {
            ...positionBase,
            quantity: result.quantity,
            cost_basis: result.cost_basis,
            updated_at: now,
          })
        : state.positions;

      const prevSell = baseTxs.find((t) => t.id === editedTx.id) ?? null;
      let fundingLocations = applyFundingBalanceTxChange(
        {
          ...state,
          fundingLocations: mergeFundingSeeds(
            state.fundingLocations || [],
            input.fundingSeeds,
          ),
        },
        prevSell,
        editedTx,
        now,
      );

      if (nextRealized) {
        const prevRealized =
          baseTxs.find((t) => t.id === nextRealized.id) ?? null;
        fundingLocations = applyFundingBalanceTxChange(
          { fundingLocations, rates: state.rates },
          prevRealized,
          nextRealized,
          now,
        );
      }

      set({ positions, transactions, fundingLocations });
      requestSyncOnWrite();
      return null;
    },

    deletePositionBuy: (input) => {
      const state = get();
      const baseTxs = mergeRowsById(state.transactions, input.positionTrades);
      const result = replayCancelPositionBuy(baseTxs, input.txId);
      if (!result.ok) return result.error;

      const target = baseTxs.find((t) => t.id === input.txId);
      if (!target) return "找不到這筆投資明細，可能已被刪除";

      const now = Date.now();
      const deletedTx: Transaction = {
        ...target,
        is_deleted: 1,
        updated_at: now,
      };
      const transactions = applySellRealizedUpdates(
        upsertTxRow(state.transactions, deletedTx),
        baseTxs,
        result.sellRealized,
        now,
      );

      const positionBase = resolveRow(
        state.positions,
        target.position_id || "",
        input.positionSeed,
      );
      const positions = positionBase
        ? upsertPositionRow(state.positions, {
            ...positionBase,
            quantity: result.quantity,
            cost_basis: result.cost_basis,
            updated_at: now,
          })
        : state.positions;

      const fundingLocations = applyFundingBalanceTxChange(
        {
          ...state,
          fundingLocations: mergeFundingSeeds(
            state.fundingLocations || [],
            input.fundingSeeds,
          ),
        },
        target,
        deletedTx,
        now,
      );

      set({ positions, transactions, fundingLocations });
      requestSyncOnWrite();
      return null;
    },

    deletePositionDividend: (input) => {
      const state = get();
      const baseTxs = mergeRowsById(state.transactions, input.positionTrades);
      const target = baseTxs.find((t) => t.id === input.txId);
      if (!target || target.is_deleted === 1) {
        return "找不到這筆配息紀錄，可能已被刪除";
      }
      if (target.kind !== "dividend" || !target.position_id) {
        return "此類型的投資明細不支援刪除配息";
      }

      const pairedDrip = target.id.startsWith("div-")
        ? (baseTxs.find(
            (t) =>
              t.id === `drip-${target.id.slice("div-".length)}` &&
              t.is_deleted !== 1 &&
              t.kind === "buy" &&
              t.position_id === target.position_id,
          ) ?? null)
        : null;

      let replay: ReturnType<typeof replayCancelPositionBuy> | null = null;
      let positionBase: Position | undefined;
      if (pairedDrip) {
        positionBase = resolveRow(
          state.positions,
          target.position_id,
          input.positionSeed,
        );
        if (!positionBase) {
          return "找不到對應持倉";
        }
        replay = replayCancelPositionBuy(baseTxs, pairedDrip.id);
        if (!replay.ok) return replay.error;
      }

      const now = Date.now();
      const deletedDiv: Transaction = {
        ...target,
        is_deleted: 1,
        updated_at: now,
      };
      let transactions = upsertTxRow(state.transactions, deletedDiv);
      let positions = state.positions;
      let fundingLocations = applyFundingBalanceTxChange(
        {
          ...state,
          fundingLocations: mergeFundingSeeds(
            state.fundingLocations || [],
            input.fundingSeeds,
          ),
        },
        target,
        deletedDiv,
        now,
      );

      if (pairedDrip && replay?.ok && positionBase) {
        const deletedDrip: Transaction = {
          ...pairedDrip,
          is_deleted: 1,
          updated_at: now,
        };
        transactions = applySellRealizedUpdates(
          upsertTxRow(transactions, deletedDrip),
          baseTxs,
          replay.sellRealized,
          now,
        );
        positions = upsertPositionRow(state.positions, {
          ...positionBase,
          quantity: replay.quantity,
          cost_basis: replay.cost_basis,
          updated_at: now,
        });
        fundingLocations = applyFundingBalanceTxChange(
          { fundingLocations, rates: state.rates },
          pairedDrip,
          deletedDrip,
          now,
        );
      }

      set({ positions, transactions, fundingLocations });
      requestSyncOnWrite();
      return null;
    },

    ensureDefaultDividendCategory: (seeds) => {
      const state = get();
      const mergedGroups = mergeRowsById(state.groups || [], seeds?.groups);
      const mergedCategories = mergeRowsById(
        state.categories || [],
        seeds?.categories,
      );
      const existingId = pickDefaultDividendCategoryId(
        mergedCategories,
        mergedGroups,
      );
      if (existingId) return existingId;

      const now = Date.now();
      const existingInvestGroup = mergedGroups.find(
        (g) => g.is_deleted !== 1 && g.name.trim() === "投資",
      );
      let investGroupId: string;
      let nextGroups = state.groups || [];
      if (existingInvestGroup) {
        // If found in cold-cache seeds.groups, the group already exists remotely
        // and is merged via React Query, so state.groups can stay untouched.
        investGroupId = existingInvestGroup.id;
      } else {
        const hasCustomizedDefaultGroup = mergedGroups.some(
          (g) => g.id === DEFAULT_INVEST_GROUP_ID && g.is_deleted !== 1,
        );
        investGroupId = hasCustomizedDefaultGroup
          ? `group_invest_${now}`
          : DEFAULT_INVEST_GROUP_ID;
        nextGroups = upsertRowById(state.groups || [], {
          id: investGroupId,
          name: "投資",
          updated_at: now,
          is_deleted: 0,
        });
      }

      const hasCustomizedDefaultCategory = mergedCategories.some(
        (c) => c.id === DEFAULT_DIVIDEND_CATEGORY_ID && c.is_deleted !== 1,
      );
      const categoryId = hasCustomizedDefaultCategory
        ? `cat_invest_dividend_${now}`
        : DEFAULT_DIVIDEND_CATEGORY_ID;
      const nextCategories = upsertRowById<CategoryItem>(
        state.categories || [],
        {
          id: categoryId,
          group_id: investGroupId,
          name: "配息",
          type: "income",
          updated_at: now,
          is_deleted: 0,
        },
      );
      set({ groups: nextGroups, categories: nextCategories });
      requestSyncOnWrite();
      return categoryId;
    },
  };
}

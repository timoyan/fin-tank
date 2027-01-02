import type {
  FinanceActions,
  StoreGet,
  StoreSet,
} from "@/shared/model/finance/financeActions/types";
import {
  isAllowedDataSourceProviderForInstrument,
  isValidDataSourceCode,
  normalizeDataSourceCode,
} from "@/shared/model/finance/fundNavSync";
import {
  findDuplicateBookInstrument,
  normalizePortfolioSymbol,
  portfolioPositionIdForInstrument,
  replayPortfolioBookTrades,
} from "@/shared/model/finance/portfolioBookHoldings";
import type {
  PortfolioAssetClass,
  PortfolioBookInstrument,
  PortfolioBookPosition,
  PortfolioBookTrade,
  PortfolioBookTradeKind,
} from "@/shared/model/finance/types";

function upsertById<T extends { id: string }>(
  list: readonly T[],
  item: T,
): T[] {
  const idx = list.findIndex((x) => x.id === item.id);
  if (idx === -1) return [...list, item];
  const next = list.slice();
  next[idx] = item;
  return next;
}

function mergeById<T extends { id: string; updated_at: number }>(
  storeRows: readonly T[],
  seedRows: readonly T[] | undefined,
): T[] {
  if (!seedRows || seedRows.length === 0) return [...storeRows];
  const map = new Map<string, T>();
  for (const r of seedRows) map.set(r.id, r);
  for (const r of storeRows) {
    const prev = map.get(r.id);
    if (!prev || r.updated_at >= prev.updated_at) map.set(r.id, r);
  }
  return Array.from(map.values());
}

function makeId(prefix: string): string {
  const uuid =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${uuid}`;
}

export function createPortfolioBookHoldingsActions(
  set: StoreSet,
  get: StoreGet,
): Partial<FinanceActions> {
  function applyReplayToState(opts: {
    bookId: string;
    instrumentId: string;
    candidateTrades: PortfolioBookTrade[];
    changedTradeId: string;
    now: number;
    existingPositions: readonly PortfolioBookPosition[];
    existingTrades: readonly PortfolioBookTrade[];
  }): string | null {
    const replay = replayPortfolioBookTrades(opts.candidateTrades);
    if (!replay.ok) {
      return "holdings.errors.oversell";
    }

    const posId = portfolioPositionIdForInstrument(opts.instrumentId);
    const nextPos: PortfolioBookPosition = {
      id: posId,
      book_id: opts.bookId,
      instrument_id: opts.instrumentId,
      quantity: replay.quantity,
      cost_basis: replay.costBasis,
      updated_at: opts.now,
      is_deleted: 0,
    };

    const replayedMap = new Map(replay.replayedTrades.map((t) => [t.id, t]));
    let nextTrades = [...opts.existingTrades];

    for (const cand of opts.candidateTrades) {
      const replayed = replayedMap.get(cand.id);
      if (!replayed) {
        // Only write the changed soft-deleted row
        if (cand.id === opts.changedTradeId) {
          nextTrades = upsertById(nextTrades, cand);
        }
        continue;
      }

      const realizedChanged =
        replayed.kind === "sell" && replayed.realized_pnl !== cand.realized_pnl;

      if (cand.id === opts.changedTradeId) {
        nextTrades = upsertById(nextTrades, {
          ...replayed,
          updated_at: realizedChanged
            ? Math.max(opts.now, cand.updated_at + 1)
            : cand.updated_at,
        });
      } else if (realizedChanged) {
        nextTrades = upsertById(nextTrades, {
          ...replayed,
          updated_at: Math.max(opts.now, cand.updated_at + 1),
        });
      }
    }

    set({
      portfolioPositions: upsertById(opts.existingPositions, nextPos),
      portfolioTrades: nextTrades,
    });
    return null;
  }

  return {
    addPortfolioInstrument: (input) => {
      const state = get();
      const symbol = normalizePortfolioSymbol(input.symbol);
      const name = input.name.trim();
      if (!symbol) return "holdings.errors.symbolRequired";
      if (!name) return "holdings.errors.nameRequired";

      const mergedInstruments = mergeById(
        state.portfolioInstruments || [],
        input.instrumentsSeed,
      );
      if (
        findDuplicateBookInstrument(
          mergedInstruments,
          input.bookId,
          symbol,
          input.currency,
        )
      ) {
        return "holdings.errors.duplicateInstrument";
      }

      const now = Date.now();
      const id = input.id || makeId("pinstr");
      const assetClass: PortfolioAssetClass =
        input.asset_class === "etf" || input.asset_class === "fund"
          ? input.asset_class
          : "stock";
      const currency = input.currency === "USD" ? "USD" : "TWD";
      const lastPrice =
        typeof input.last_price === "number" &&
        Number.isFinite(input.last_price) &&
        input.last_price >= 0
          ? input.last_price
          : 0;

      const instr: PortfolioBookInstrument = {
        id,
        book_id: input.bookId,
        symbol,
        name,
        currency,
        asset_class: assetClass,
        last_price: lastPrice,
        last_price_at: lastPrice > 0 ? now : 0,
        data_source_provider: null,
        data_source_code: null,
        last_synced_nav_date: null,
        updated_at: now,
        is_deleted: 0,
      };
      const pos: PortfolioBookPosition = {
        id: portfolioPositionIdForInstrument(id),
        book_id: input.bookId,
        instrument_id: id,
        quantity: 0,
        cost_basis: 0,
        updated_at: now,
        is_deleted: 0,
      };

      set({
        portfolioInstruments: upsertById(
          state.portfolioInstruments || [],
          instr,
        ),
        portfolioPositions: upsertById(state.portfolioPositions || [], pos),
      });
      return null;
    },

    updatePortfolioInstrument: (input) => {
      const state = get();
      const mergedInstruments = mergeById(
        state.portfolioInstruments || [],
        input.instrumentsSeed,
      );
      const existing = mergedInstruments.find(
        (i) => i.id === input.id && i.is_deleted !== 1,
      );
      if (!existing) return "holdings.errors.instrumentNotFound";

      const symbol =
        input.symbol !== undefined
          ? normalizePortfolioSymbol(input.symbol)
          : existing.symbol;
      const name = input.name !== undefined ? input.name.trim() : existing.name;
      const currency =
        input.currency !== undefined
          ? input.currency === "USD"
            ? "USD"
            : "TWD"
          : existing.currency;
      const assetClass: PortfolioAssetClass =
        input.asset_class !== undefined
          ? input.asset_class === "etf" || input.asset_class === "fund"
            ? input.asset_class
            : "stock"
          : existing.asset_class;

      if (!symbol) return "holdings.errors.symbolRequired";
      if (!name) return "holdings.errors.nameRequired";

      if (currency !== existing.currency) {
        const mergedTrades = mergeById(
          state.portfolioTrades || [],
          input.tradesSeed,
        );
        const hasActiveTrade = mergedTrades.some(
          (t) =>
            t.book_id === existing.book_id &&
            t.instrument_id === existing.id &&
            t.is_deleted !== 1,
        );
        if (hasActiveTrade) {
          return "holdings.errors.currencyLockedWithTrades";
        }
      }

      if (
        findDuplicateBookInstrument(
          mergedInstruments,
          existing.book_id,
          symbol,
          currency,
          existing.id,
        )
      ) {
        return "holdings.errors.duplicateInstrument";
      }

      const sourceStillValid =
        existing.data_source_provider &&
        existing.data_source_code &&
        isAllowedDataSourceProviderForInstrument(
          { asset_class: assetClass, currency },
          existing.data_source_provider,
        );

      const updated: PortfolioBookInstrument = {
        ...existing,
        symbol,
        name,
        currency,
        asset_class: assetClass,
        data_source_provider: sourceStillValid
          ? existing.data_source_provider
          : null,
        data_source_code: sourceStillValid ? existing.data_source_code : null,
        last_synced_nav_date: sourceStillValid
          ? existing.last_synced_nav_date
          : null,
        updated_at: Date.now(),
      };

      set({
        portfolioInstruments: upsertById(
          state.portfolioInstruments || [],
          updated,
        ),
      });
      return null;
    },

    deletePortfolioInstrument: (input) => {
      const state = get();
      const mergedInstruments = mergeById(
        state.portfolioInstruments || [],
        input.instrumentsSeed,
      );
      const existing = mergedInstruments.find(
        (i) => i.id === input.id && i.is_deleted !== 1,
      );
      if (!existing) return "holdings.errors.instrumentNotFound";

      const mergedTrades = mergeById(
        state.portfolioTrades || [],
        input.tradesSeed,
      );
      const hasActiveTrade = mergedTrades.some(
        (t) =>
          t.book_id === existing.book_id &&
          t.instrument_id === existing.id &&
          t.is_deleted !== 1,
      );
      if (hasActiveTrade) {
        return "holdings.errors.instrumentHasTrades";
      }

      const now = Date.now();
      const deletedInstr: PortfolioBookInstrument = {
        ...existing,
        updated_at: now,
        is_deleted: 1,
      };
      const posId = portfolioPositionIdForInstrument(existing.id);
      const tombstonePos: PortfolioBookPosition = {
        id: posId,
        book_id: existing.book_id,
        instrument_id: existing.id,
        quantity: 0,
        cost_basis: 0,
        updated_at: now,
        is_deleted: 1,
      };

      set({
        portfolioInstruments: upsertById(
          state.portfolioInstruments || [],
          deletedInstr,
        ),
        portfolioPositions: upsertById(
          state.portfolioPositions || [],
          tombstonePos,
        ),
      });
      return null;
    },

    updatePortfolioInstrumentPrice: (input) => {
      const state = get();
      const mergedInstruments = mergeById(
        state.portfolioInstruments || [],
        input.instrumentSeed ? [input.instrumentSeed] : undefined,
      );
      const existing = mergedInstruments.find(
        (i) => i.id === input.instrumentId && i.is_deleted !== 1,
      );
      if (!existing) return;
      if (!Number.isFinite(input.price) || input.price < 0) return;

      const now = Date.now();
      const updated: PortfolioBookInstrument = {
        ...existing,
        last_price: input.price,
        last_price_at: now,
        ...(input.syncedNavDate !== undefined
          ? { last_synced_nav_date: input.syncedNavDate }
          : {}),
        updated_at: now,
      };
      set({
        portfolioInstruments: upsertById(
          state.portfolioInstruments || [],
          updated,
        ),
      });
    },

    updatePortfolioInstrumentDataSource: (input) => {
      const state = get();
      const mergedInstruments = mergeById(
        state.portfolioInstruments || [],
        input.instrumentSeed ? [input.instrumentSeed] : undefined,
      );
      const existing = mergedInstruments.find(
        (i) => i.id === input.instrumentId && i.is_deleted !== 1,
      );
      if (!existing) return "holdings.errors.instrumentNotFound";

      const now = Date.now();
      if (!input.provider || !input.code) {
        set({
          portfolioInstruments: upsertById(state.portfolioInstruments || [], {
            ...existing,
            data_source_provider: null,
            data_source_code: null,
            last_synced_nav_date: null,
            updated_at: now,
          }),
        });
        return null;
      }

      if (!isAllowedDataSourceProviderForInstrument(existing, input.provider)) {
        return "holdings.errors.sourceNotAllowed";
      }
      const normCode = normalizeDataSourceCode(input.provider, input.code);
      if (!isValidDataSourceCode(input.provider, normCode)) {
        return "holdings.errors.invalidSourceCode";
      }

      set({
        portfolioInstruments: upsertById(state.portfolioInstruments || [], {
          ...existing,
          data_source_provider: input.provider,
          data_source_code: normCode,
          last_synced_nav_date: null,
          updated_at: now,
        }),
      });
      return null;
    },

    recordPortfolioTrade: (input) => {
      const state = get();
      const mergedInstruments = mergeById(
        state.portfolioInstruments || [],
        input.instrumentsSeed,
      );
      const instr = mergedInstruments.find(
        (i) =>
          i.id === input.instrumentId &&
          i.book_id === input.bookId &&
          i.is_deleted !== 1,
      );
      if (!instr) return "holdings.errors.instrumentNotFound";
      if (!input.date) return "holdings.errors.dateRequired";

      const kind: PortfolioBookTradeKind = input.kind;
      const fee =
        typeof input.fee === "number" && Number.isFinite(input.fee)
          ? Math.max(0, input.fee)
          : 0;
      const quantity = kind === "dividend" ? 0 : Number(input.quantity) || 0;
      const unitPrice = kind === "dividend" ? 0 : Number(input.unit_price) || 0;
      const amount =
        kind === "dividend" ? Number(input.amount) || 0 : quantity * unitPrice;

      if (kind !== "dividend" && quantity <= 0)
        return "holdings.errors.quantityPositive";
      if (kind !== "dividend" && unitPrice < 0)
        return "holdings.errors.unitPriceNonNegative";
      if (kind === "dividend" && amount <= 0)
        return "holdings.errors.dividendPositive";

      const now = Date.now();
      const newTrade: PortfolioBookTrade = {
        id: input.id || makeId("ptrade"),
        book_id: input.bookId,
        instrument_id: input.instrumentId,
        kind,
        date: input.date,
        quantity,
        unit_price: unitPrice,
        amount,
        fee,
        realized_pnl: null,
        currency: instr.currency,
        note: input.note?.trim() ? input.note.trim() : null,
        created_by: input.created_by ?? null,
        updated_at: now,
        is_deleted: 0,
      };

      const mergedTrades = mergeById(
        state.portfolioTrades || [],
        input.tradesSeed,
      );
      const scopedTrades = mergedTrades.filter(
        (t) =>
          t.book_id === input.bookId && t.instrument_id === input.instrumentId,
      );

      return applyReplayToState({
        bookId: input.bookId,
        instrumentId: input.instrumentId,
        candidateTrades: [...scopedTrades, newTrade],
        changedTradeId: newTrade.id,
        now,
        existingPositions: state.portfolioPositions || [],
        existingTrades: state.portfolioTrades || [],
      });
    },

    updatePortfolioTrade: (input) => {
      const state = get();
      const mergedTrades = mergeById(
        state.portfolioTrades || [],
        input.tradesSeed,
      );
      const existing = mergedTrades.find(
        (t) => t.id === input.id && t.is_deleted !== 1,
      );
      if (!existing) return "holdings.errors.tradeNotFound";

      const kind = input.kind ?? existing.kind;
      const date = input.date ?? existing.date;
      if (!date) return "holdings.errors.dateRequired";
      const fee =
        input.fee !== undefined
          ? Math.max(0, Number(input.fee) || 0)
          : existing.fee;
      const quantity =
        kind === "dividend"
          ? 0
          : input.quantity !== undefined
            ? Number(input.quantity) || 0
            : existing.quantity;
      const unitPrice =
        kind === "dividend"
          ? 0
          : input.unit_price !== undefined
            ? Number(input.unit_price) || 0
            : existing.unit_price;
      const amount =
        kind === "dividend"
          ? input.amount !== undefined
            ? Number(input.amount) || 0
            : existing.amount
          : quantity * unitPrice;

      if (kind !== "dividend" && quantity <= 0)
        return "holdings.errors.quantityPositive";
      if (kind !== "dividend" && unitPrice < 0)
        return "holdings.errors.unitPriceNonNegative";
      if (kind === "dividend" && amount <= 0)
        return "holdings.errors.dividendPositive";

      const now = Date.now();
      const updatedTrade: PortfolioBookTrade = {
        ...existing,
        kind,
        date,
        quantity,
        unit_price: unitPrice,
        amount,
        fee,
        note:
          input.note !== undefined
            ? input.note?.trim()
              ? input.note.trim()
              : null
            : existing.note,
        updated_at: Math.max(now, existing.updated_at + 1),
      };

      const scopedTrades = mergedTrades
        .filter(
          (t) =>
            t.book_id === existing.book_id &&
            t.instrument_id === existing.instrument_id,
        )
        .map((t) => (t.id === existing.id ? updatedTrade : t));

      return applyReplayToState({
        bookId: existing.book_id,
        instrumentId: existing.instrument_id,
        candidateTrades: scopedTrades,
        changedTradeId: updatedTrade.id,
        now,
        existingPositions: state.portfolioPositions || [],
        existingTrades: state.portfolioTrades || [],
      });
    },

    deletePortfolioTrade: (input) => {
      const state = get();
      const mergedTrades = mergeById(
        state.portfolioTrades || [],
        input.tradesSeed,
      );
      const existing = mergedTrades.find(
        (t) => t.id === input.id && t.is_deleted !== 1,
      );
      if (!existing) return "holdings.errors.tradeNotFound";

      const now = Date.now();
      const deletedTrade: PortfolioBookTrade = {
        ...existing,
        updated_at: Math.max(now, existing.updated_at + 1),
        is_deleted: 1,
      };
      const scopedTrades = mergedTrades
        .filter(
          (t) =>
            t.book_id === existing.book_id &&
            t.instrument_id === existing.instrument_id,
        )
        .map((t) => (t.id === existing.id ? deletedTrade : t));

      return applyReplayToState({
        bookId: existing.book_id,
        instrumentId: existing.instrument_id,
        candidateTrades: scopedTrades,
        changedTradeId: deletedTrade.id,
        now,
        existingPositions: state.portfolioPositions || [],
        existingTrades: state.portfolioTrades || [],
      });
    },
  };
}

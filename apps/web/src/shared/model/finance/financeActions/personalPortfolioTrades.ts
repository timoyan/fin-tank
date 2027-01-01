import currency from "currency.js";
import {
  mergeFundingSeeds,
  upsertPositionRow,
} from "@/shared/model/finance/financeActions/personalPortfolioRows";
import { resolveRow } from "@/shared/model/finance/financeActions/seedRow";
import type {
  FinanceActions,
  StoreGet,
  StoreSet,
} from "@/shared/model/finance/financeActions/types";
import { applyFundingBalanceTxCreates } from "@/shared/model/finance/fundingBalance";
import { todayLocalYmd } from "@/shared/model/finance/scheduleTime";
import type { Position, Transaction } from "@/shared/model/finance/types";
import { requestSyncOnWrite } from "@/shared/sync/syncOnWrite";

type Input<K extends keyof FinanceActions> = Parameters<FinanceActions[K]>[0];

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 8);
}

function resolveBuyPosition(
  get: StoreGet,
  input: Input<"buyPosition">,
  now: number,
): Position {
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
  return position;
}

function buildBuyTx(
  input: Input<"buyPosition">,
  position: Position,
  ids: { buyId: string; today: string; now: number },
  qty: number,
  amount: number,
): Transaction {
  return {
    id: ids.buyId,
    date: ids.today,
    category_id: "system-buy",
    amount: -amount,
    source_funding_id: input.cashTankId,
    dest_funding_id: null,
    description: input.description ?? "買入投資",
    currency: "TWD",
    exchange_rate: 1.0,
    updated_at: ids.now,
    is_deleted: 0,
    kind: "buy",
    position_id: position.id,
    quantity: qty,
  };
}

function buildFeeTx(
  input: Input<"buyPosition">,
  position: Position,
  feeId: string,
  today: string,
  now: number,
  fee: number,
  feeCategoryId: string,
): Transaction {
  return {
    id: feeId,
    date: today,
    category_id: feeCategoryId,
    amount: -Math.abs(fee),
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
  };
}

export function buyPosition(
  get: StoreGet,
  set: StoreSet,
  input: Input<"buyPosition">,
): void {
  const qty = Math.abs(input.quantity);
  const amount = Math.abs(input.amount);
  if (qty === 0 || amount === 0) return;
  const now = Date.now();
  const today = input.date || new Date().toISOString().split("T")[0];
  if (input.id && get().transactions.some((t) => t.id === input.id)) {
    return;
  }
  const buyId =
    input.id || `buy-${input.instrumentId}-${now}-${randomSuffix()}`;
  const position = resolveBuyPosition(get, input, now);
  const newQty = currency(position.quantity).add(qty).value;
  const newCost = currency(position.cost_basis).add(amount).value;
  const positions = upsertPositionRow(get().positions, {
    ...position,
    quantity: newQty,
    cost_basis: newCost,
    updated_at: now,
  });

  const txs = [
    ...get().transactions,
    buildBuyTx(input, position, { buyId, today, now }, qty, amount),
  ];
  if (input.fee && input.fee > 0 && input.feeCategoryId) {
    const feeId = input.feeId || `fee-${position.id}-${now}-${randomSuffix()}`;
    if (
      !txs.some((t) => t.id === feeId) &&
      !get().transactions.some((t) => t.id === feeId)
    ) {
      txs.push(
        buildFeeTx(
          input,
          position,
          feeId,
          today,
          now,
          input.fee,
          input.feeCategoryId,
        ),
      );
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
}

function buildSellTxs(
  input: Input<"sellPosition">,
  position: Position,
  trade: {
    qty: number;
    proceeds: number;
    realized: number;
    today: string;
    now: number;
  },
): { sellTx: Transaction; realizedTx: Transaction } {
  const { qty, proceeds, realized, today, now } = trade;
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
  return { sellTx, realizedTx };
}

export function sellPosition(
  get: StoreGet,
  set: StoreSet,
  input: Input<"sellPosition">,
): void {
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
  const newCost = currency(position.cost_basis).subtract(costReleased).value;

  const updatedPosition = {
    ...position,
    quantity: newQty,
    cost_basis: Math.max(0, newCost),
    updated_at: now,
  };
  const positions = upsertPositionRow(get().positions, updatedPosition);

  const { sellTx, realizedTx } = buildSellTxs(input, position, {
    qty,
    proceeds,
    realized,
    today,
    now,
  });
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
}

function resolveDividendFxRate(get: StoreGet, txCurrency: string): number {
  if (txCurrency === "TWD") return 1.0;
  const ratesMap = get().rates?.rates || {};
  const rawRate = ratesMap[txCurrency];
  // 缺乏或無效的非台幣匯率於寫入時鎖定為 1.0，避免後續投影改用即時匯率回算歷史配息
  return rawRate && Number.isFinite(rawRate) && rawRate > 0 ? rawRate : 1.0;
}

export function recordDividend(
  get: StoreGet,
  set: StoreSet,
  input: Input<"recordDividend">,
): void {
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
  const exchangeRate = resolveDividendFxRate(get, txCurrency);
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

  if (input.reinvest && input.reinvestQuantity && input.reinvestQuantity > 0) {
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
}

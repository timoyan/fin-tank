import {
  applySellRealizedUpdates,
  mergeFundingSeeds,
  mergeRowsById,
  upsertPositionRow,
  upsertTxRow,
} from "@/shared/model/finance/financeActions/personalPortfolioRows";
import { resolveRow } from "@/shared/model/finance/financeActions/seedRow";
import type {
  FinanceActions,
  StoreGet,
  StoreSet,
} from "@/shared/model/finance/financeActions/types";
import { applyFundingBalanceTxChange } from "@/shared/model/finance/fundingBalance";
import {
  replayCancelPositionBuy,
  replayPositionTrade,
} from "@/shared/model/finance/positionReplay";
import type { Position, Transaction } from "@/shared/model/finance/types";
import { requestSyncOnWrite } from "@/shared/sync/syncOnWrite";

type Input<K extends keyof FinanceActions> = Parameters<FinanceActions[K]>[0];

function resolveEditedRealized(
  baseTxs: Transaction[],
  editedTx: Transaction,
  realizedAmount: number | undefined,
  realizedCategoryId: string | undefined,
  now: number,
): Transaction | null {
  if (editedTx.kind !== "sell" || !editedTx.id.startsWith("sell-")) return null;
  const realizedId = `realized-${editedTx.id.slice("sell-".length)}`;
  const prevRealized =
    baseTxs.find((t) => t.id === realizedId && t.is_deleted !== 1) ?? null;
  if (!prevRealized) return null;
  return {
    ...prevRealized,
    amount: realizedAmount ?? prevRealized.amount,
    category_id: realizedCategoryId ?? prevRealized.category_id,
    updated_at: now,
  };
}

export function editPositionTrade(
  get: StoreGet,
  set: StoreSet,
  input: Input<"editPositionTrade">,
): string | null {
  const state = get();
  const baseTxs = mergeRowsById(state.transactions, input.positionTrades);
  const result = replayPositionTrade(baseTxs, input);
  if (!result.ok) {
    return result.error;
  }
  const now = Date.now();
  const editedTx: Transaction = { ...result.editedTx, updated_at: now };
  let transactions = upsertTxRow(state.transactions, editedTx);

  const nextRealized = resolveEditedRealized(
    baseTxs,
    editedTx,
    result.realizedAmount,
    input.realizedCategoryId,
    now,
  );
  if (nextRealized) {
    transactions = upsertTxRow(transactions, nextRealized);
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
    const prevRealized = baseTxs.find((t) => t.id === nextRealized.id) ?? null;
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
}

export function deletePositionBuy(
  get: StoreGet,
  set: StoreSet,
  input: Input<"deletePositionBuy">,
): string | null {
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
}

function findPairedDrip(
  baseTxs: Transaction[],
  target: Transaction,
): Transaction | null {
  if (!target.id.startsWith("div-")) return null;
  const dripId = `drip-${target.id.slice("div-".length)}`;
  return (
    baseTxs.find(
      (t) =>
        t.id === dripId &&
        t.is_deleted !== 1 &&
        t.kind === "buy" &&
        t.position_id === target.position_id,
    ) ?? null
  );
}

export function deletePositionDividend(
  get: StoreGet,
  set: StoreSet,
  input: Input<"deletePositionDividend">,
): string | null {
  const state = get();
  const baseTxs = mergeRowsById(state.transactions, input.positionTrades);
  const target = baseTxs.find((t) => t.id === input.txId);
  if (!target || target.is_deleted === 1) {
    return "找不到這筆配息紀錄，可能已被刪除";
  }
  if (target.kind !== "dividend" || !target.position_id) {
    return "此類型的投資明細不支援刪除配息";
  }

  const pairedDrip = findPairedDrip(baseTxs, target);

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
}

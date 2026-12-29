import { softDeleteRow } from "@/shared/model/finance/financeActions/seedRow";
import type {
  FinanceActions,
  StoreGet,
  StoreSet,
} from "@/shared/model/finance/financeActions/types";
import { applyFundingBalanceTxChange } from "@/shared/model/finance/fundingBalance";
import { normalizeSchedule } from "@/shared/model/finance/scheduleNormalize";
import type { ScheduleRule, Transaction } from "@/shared/model/finance/types";
import { requestSyncOnWrite } from "@/shared/sync/syncOnWrite";

export function createPersonalTxActions(
  set: StoreSet,
  get: StoreGet,
): Partial<FinanceActions> {
  return {
    saveTransaction: (tx) => {
      const state = get();
      const existing = state.transactions || [];
      const prev = existing.find((t) => t.id === tx.id) ?? null;
      const newTx: Transaction = {
        ...tx,
        updated_at: Date.now(),
      };
      const txs = existing.filter((t) => t.id !== tx.id);
      txs.push(newTx);
      set({
        transactions: txs,
        fundingLocations: applyFundingBalanceTxChange(state, prev, newTx),
      });
      requestSyncOnWrite();
    },

    deleteTransaction: (id, seed) => {
      const state = get();
      const now = Date.now();
      const result = softDeleteRow(state.transactions || [], id, seed, now);
      if (!result) return;
      const next = { ...result.prev, is_deleted: 1 as const, updated_at: now };
      set({
        transactions: result.next,
        fundingLocations: applyFundingBalanceTxChange(state, result.prev, next),
      });
      requestSyncOnWrite();
    },

    saveSchedule: (rule) => {
      const newRule: ScheduleRule = {
        ...normalizeSchedule(rule),
        updated_at: Date.now(),
      };
      const rules = get().schedules.filter((r) => r.id !== rule.id);
      rules.push(newRule);
      set({ schedules: rules });
      requestSyncOnWrite();
    },

    deleteSchedule: (id, seed) => {
      const result = softDeleteRow(get().schedules || [], id, seed);
      if (!result) return;
      set({ schedules: result.next });
      requestSyncOnWrite();
    },
  };
}

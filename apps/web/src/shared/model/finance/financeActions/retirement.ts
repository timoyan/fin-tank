import type {
  FinanceActions,
  StoreGet,
  StoreSet,
} from "@/shared/model/finance/financeActions/types";
import {
  normalizeRetirementCashflowEvent,
  normalizeRetirementExternalAsset,
  normalizeRetirementPlan,
} from "@/shared/model/finance/types";
import { requestSyncOnWrite } from "@/shared/sync/syncOnWrite";

export function createRetirementActions(
  set: StoreSet,
  get: StoreGet,
): Partial<FinanceActions> {
  return {
    saveRetirementPlan: (plan) => {
      const now = Date.now();
      const normalized = normalizeRetirementPlan({
        ...plan,
        id: plan.id || "default",
        updated_at: now,
        is_deleted: plan.is_deleted ?? 0,
      });
      const existing = get().retirementPlans || [];
      const idx = existing.findIndex((p) => p.id === normalized.id);
      const next = [...existing];
      if (idx >= 0) next[idx] = normalized;
      else next.push(normalized);
      set({ retirementPlans: next });
      requestSyncOnWrite();
    },

    saveRetirementExternalAsset: (asset) => {
      const now = Date.now();
      const normalized = normalizeRetirementExternalAsset({
        ...asset,
        updated_at: now,
      });
      const existing = get().retirementExternalAssets || [];
      const idx = existing.findIndex((a) => a.id === normalized.id);
      const next = [...existing];
      if (idx >= 0) next[idx] = normalized;
      else next.push(normalized);
      set({ retirementExternalAssets: next });
      requestSyncOnWrite();
    },

    deleteRetirementExternalAsset: (id, seed) => {
      const existing = get().retirementExternalAssets || [];
      const idx = existing.findIndex((a) => a.id === id);
      const target =
        idx >= 0
          ? existing[idx]
          : seed?.id === id && seed.is_deleted !== 1
            ? seed
            : undefined;
      if (!target || target.is_deleted === 1) return;
      const now = Date.now();
      const deleted = { ...target, is_deleted: 1, updated_at: now };
      const next = [...existing];
      if (idx >= 0) next[idx] = deleted;
      else next.push(deleted);
      set({ retirementExternalAssets: next });
      requestSyncOnWrite();
    },

    saveRetirementCashflowEvent: (event) => {
      const now = Date.now();
      const normalized = normalizeRetirementCashflowEvent({
        ...event,
        updated_at: now,
      });
      const existing = get().retirementCashflowEvents || [];
      const idx = existing.findIndex((e) => e.id === normalized.id);
      const next = [...existing];
      if (idx >= 0) next[idx] = normalized;
      else next.push(normalized);
      set({ retirementCashflowEvents: next });
      requestSyncOnWrite();
    },

    deleteRetirementCashflowEvent: (id, seed) => {
      const existing = get().retirementCashflowEvents || [];
      const idx = existing.findIndex((e) => e.id === id);
      const target =
        idx >= 0
          ? existing[idx]
          : seed?.id === id && seed.is_deleted !== 1
            ? seed
            : undefined;
      if (!target || target.is_deleted === 1) return;
      const now = Date.now();
      const deleted = { ...target, is_deleted: 1, updated_at: now };
      const next = [...existing];
      if (idx >= 0) next[idx] = deleted;
      else next.push(deleted);
      set({ retirementCashflowEvents: next });
      requestSyncOnWrite();
    },
  };
}

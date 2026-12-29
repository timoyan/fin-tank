import { create } from "zustand";
import { persist } from "zustand/middleware";
import { PENDING_STORAGE_KEY } from "@/shared/auth/purgeLegacyLocalState";
import type { FinanceStore } from "@/shared/model/finance/financeActions";
import { createFinanceActions } from "@/shared/model/finance/financeActions";
import {
  INITIAL_STATE,
  mergePersistedState,
  partializeFinancePersist,
} from "@/shared/model/finance/persistMerge";

export const useFinanceStore = create<FinanceStore>()(
  persist(
    (set, get) => ({
      ...INITIAL_STATE,
      ...createFinanceActions(set, get),
    }),
    {
      name: PENDING_STORAGE_KEY,
      skipHydration: true,
      partialize: (state) =>
        partializeFinancePersist(state) as unknown as FinanceStore,
      merge: (persistedState, currentState) => {
        const merged = mergePersistedState(persistedState, currentState);
        return {
          ...currentState,
          ...merged,
        };
      },
    },
  ),
);

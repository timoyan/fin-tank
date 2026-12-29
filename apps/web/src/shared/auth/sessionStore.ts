import {
  clearUserLocalState,
  PENDING_STORAGE_KEY,
  storageKeyForUser,
} from "@/shared/auth/purgeLegacyLocalState";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";

/** Bind zustand persist to per-user key and rehydrate. */
export async function bindStoreToUser(userId: string): Promise<void> {
  useFinanceStore.persist.setOptions({ name: storageKeyForUser(userId) });
  await useFinanceStore.persist.rehydrate();
}

/** Clear user cache and reset in-memory finance state to empty defaults. */
export function resetFinanceStoreForLogout(userId: string | null): void {
  if (userId) clearUserLocalState(userId);
  useFinanceStore.persist.setOptions({ name: PENDING_STORAGE_KEY });
  useFinanceStore.setState({
    ...DEFAULT_STATE,
    rates: { ...DEFAULT_STATE.rates, updated_at: Date.now() },
    tankTypes: DEFAULT_STATE.tankTypes.map((d) => ({ ...d })),
    ledgerCategories: DEFAULT_STATE.ledgerCategories.map((c) => ({ ...c })),
  });
}

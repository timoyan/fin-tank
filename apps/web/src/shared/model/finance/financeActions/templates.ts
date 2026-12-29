import type {
  FinanceActions,
  StoreGet,
  StoreSet,
} from "@/shared/model/finance/financeActions/types";
import {
  normalizeLedgerCategoryTemplateInput,
  validateLedgerCategoryTemplate,
} from "@/shared/model/finance/ledgerCategoryTemplate";
import type { LedgerCategoryTemplate } from "@/shared/model/finance/types";
import { requestSyncOnWrite } from "@/shared/sync/syncOnWrite";

export function createTemplateActions(
  set: StoreSet,
  get: StoreGet,
): Partial<FinanceActions> {
  return {
    saveLedgerCategoryTemplate: (tpl) => {
      const existing = get().ledgerCategoryTemplates || [];
      const normalized = normalizeLedgerCategoryTemplateInput(tpl);
      const err = validateLedgerCategoryTemplate(normalized, existing);
      if (err) return err;

      const now = Date.now();
      const next: LedgerCategoryTemplate = {
        ...normalized,
        updated_at: now,
      };
      const list = existing.filter((t) => t.id !== next.id);
      list.push(next);
      set({ ledgerCategoryTemplates: list });
      requestSyncOnWrite();
      return null;
    },

    deleteLedgerCategoryTemplate: (id) => {
      const now = Date.now();
      const list = (get().ledgerCategoryTemplates || []).map((t) =>
        t.id === id ? { ...t, is_deleted: 1 as const, updated_at: now } : t,
      );
      set({ ledgerCategoryTemplates: list });
      requestSyncOnWrite();
    },
  };
}

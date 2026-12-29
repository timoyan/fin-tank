import { planMoveCategoryItem } from "@/shared/model/finance/categoryMigrate";
import {
  formatCreditCardBillDescription,
  splitCreditCardBillPayment,
} from "@/shared/model/finance/creditCardBill";
import {
  softDeleteRow,
  withFundingRow,
} from "@/shared/model/finance/financeActions/seedRow";
import type {
  FinanceActions,
  StoreGet,
  StoreSet,
} from "@/shared/model/finance/financeActions/types";
import { applyFundingBalanceTxCreates } from "@/shared/model/finance/fundingBalance";
import {
  canDeleteBank,
  kindFromLegacyTankType,
  listTransferEligible,
  normalizeBank,
  normalizeFundingKind,
  normalizeFundingLocation,
  tankMirrorFromFunding,
  validateCreditCardLast4Input,
  validateFundingForBank,
} from "@/shared/model/finance/fundingKinds";
import { getTanksWithBalances } from "@/shared/model/finance/projections";
import {
  canPayoffTank,
  countTanksUsingType,
  isAssetClassification,
  normalizeCardLast4,
  normalizeTankType,
  normalizeTankTypeDef,
} from "@/shared/model/finance/tankTypes";
import type {
  FundingLocation,
  Transaction,
} from "@/shared/model/finance/types";
import { requestSyncOnWrite } from "@/shared/sync/syncOnWrite";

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

export function createTanksAndTypesActions(
  set: StoreSet,
  get: StoreGet,
): Partial<FinanceActions> {
  return {
    updateRates: (rates) => {
      set({ rates });
    },

    importState: (state) => {
      set(state);
    },

    transferBetweenTanks: (sourceTankId, destTankId, amount, opts) => {
      const absAmount = Math.abs(amount);
      if (
        !sourceTankId ||
        !destTankId ||
        sourceTankId === destTankId ||
        absAmount === 0
      ) {
        return;
      }
      let locs = mergeFundingSeeds(
        get().fundingLocations || [],
        opts?.fundingSeeds,
      );
      if (opts?.allowCreditCard) {
        const src = locs.find(
          (l) => l.id === sourceTankId && l.is_deleted !== 1,
        );
        const dst = locs.find((l) => l.id === destTankId && l.is_deleted !== 1);
        if (!src || !dst || src.currency !== dst.currency) return;
      } else {
        const eligible = listTransferEligible(locs, sourceTankId);
        if (!eligible.some((l) => l.id === destTankId)) {
          return;
        }
      }
      const today = new Date().toISOString().split("T")[0];
      const categoryId = opts?.categoryId || "system-transfer";
      if (opts?.id && get().transactions.some((t) => t.id === opts.id)) {
        return;
      }
      const source = locs.find((l) => l.id === sourceTankId);
      const id =
        opts?.id ||
        `transfer-${sourceTankId}-${destTankId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const newTx: Transaction = {
        id,
        date: opts?.date || today,
        category_id: categoryId,
        amount: absAmount,
        source_funding_id: sourceTankId,
        dest_funding_id: destTankId,
        description: opts?.description ?? "資金調撥",
        currency: opts?.currency || source?.currency || "TWD",
        exchange_rate: 1.0,
        updated_at: Date.now(),
        is_deleted: 0,
      };
      const state = get();
      // Persist seeded funding into write-buffer before balance bump.
      if (opts?.fundingSeeds?.length) {
        locs = mergeFundingSeeds(
          state.fundingLocations || [],
          opts.fundingSeeds,
        );
      }
      set({
        transactions: [...state.transactions, newTx],
        fundingLocations: applyFundingBalanceTxCreates(
          { ...state, fundingLocations: locs },
          [newTx],
        ),
      });
      requestSyncOnWrite();
    },

    saveBank: (bank) => {
      const next = normalizeBank({
        ...bank,
        updated_at: Date.now(),
        is_deleted: bank.is_deleted ?? 0,
      });
      const list = [...(get().banks || [])];
      const idx = list.findIndex((b) => b.id === next.id);
      if (idx >= 0) list[idx] = next;
      else list.push(next);
      set({ banks: list });
      requestSyncOnWrite();
      return null;
    },

    deleteBank: (id, bankSeed, fundingGuard) => {
      const locs = fundingGuard ?? get().fundingLocations ?? [];
      if (!canDeleteBank(id, locs)) {
        return "請先處理此銀行下的帳號或信用卡";
      }
      const result = softDeleteRow(get().banks || [], id, bankSeed);
      if (!result) return null;
      set({ banks: result.next });
      requestSyncOnWrite();
      return null;
    },

    saveFundingLocation: (loc) => {
      const kind = normalizeFundingKind(loc.kind);
      if (
        kind === "credit_card" &&
        loc.card_last4 != null &&
        String(loc.card_last4).trim() !== ""
      ) {
        const last4Err = validateCreditCardLast4Input(String(loc.card_last4));
        if (last4Err) return last4Err;
      }
      const next = normalizeFundingLocation({
        ...loc,
        updated_at: Date.now(),
        is_deleted: loc.is_deleted ?? 0,
      });
      const err = validateFundingForBank(next, get().banks || []);
      if (err) return err;
      if (next.kind === "cash") {
        const otherCash = (get().fundingLocations || []).find(
          (l) => l.id !== next.id && l.kind === "cash" && l.is_deleted !== 1,
        );
        if (otherCash) return "身上現金已存在，請編輯既有項目";
      }
      const list = [...(get().fundingLocations || [])];
      const idx = list.findIndex((l) => l.id === next.id);
      if (idx >= 0) list[idx] = next;
      else list.push(next);
      set({ fundingLocations: list });
      requestSyncOnWrite();
      return null;
    },

    deleteFundingLocation: (id, seed) => {
      const result = softDeleteRow(get().fundingLocations || [], id, seed);
      if (!result) return;
      set({ fundingLocations: result.next });
      requestSyncOnWrite();
    },

    payoffCreditCard: (sourceCheckingId, destCardId, amount) => {
      get().transferBetweenTanks(sourceCheckingId, destCardId, amount, {
        categoryId: "system-payoff",
        description: "一鍵結清負債",
        allowCreditCard: true,
      });
    },

    payCreditCardBill: (opts) => {
      const billAmount = Number(opts.billAmount);
      if (!Number.isFinite(billAmount) || billAmount <= 0) {
        return "請輸入有效的帳單金額";
      }
      const sourceTankId = String(opts.sourceTankId || "");
      const cardTankId = String(opts.cardTankId || "");
      if (!sourceTankId || !cardTankId) {
        return "請選擇扣款來源與信用卡";
      }
      if (sourceTankId === cardTankId) {
        return "扣款來源不可與信用卡相同";
      }

      const state = get();
      const tankTypes = state.tankTypes || [];
      const locs = mergeFundingSeeds(
        state.fundingLocations || [],
        opts.fundingSeeds,
      );
      const sourceLoc = locs.find(
        (l) => l.id === sourceTankId && l.is_deleted !== 1,
      );
      const cardLoc = locs.find(
        (l) => l.id === cardTankId && l.is_deleted !== 1,
      );
      if (!sourceLoc || !cardLoc) {
        return "找不到指定帳戶";
      }
      const sourceTank = tankMirrorFromFunding(sourceLoc);
      const cardTank = tankMirrorFromFunding(cardLoc);
      if (!isAssetClassification(sourceTank, tankTypes)) {
        return "扣款來源須為資產水箱";
      }
      if (!canPayoffTank(cardTank, tankTypes)) {
        return "目標水箱不支援付帳單";
      }
      if (sourceTank.currency !== cardTank.currency) {
        return "扣款來源與信用卡幣別須相同";
      }

      const tanksWithBal = getTanksWithBalances({
        ...state,
        fundingLocations: locs,
      });
      const cardBal =
        tanksWithBal.find((t) => t.id === cardTankId)?.balance ?? 0;
      const { transferAmount, expenseAmount } = splitCreditCardBillPayment(
        billAmount,
        cardBal,
      );

      if (expenseAmount > 0) {
        const catId = String(opts.expenseCategoryId || "").trim();
        if (!catId) {
          return "差額費用須選擇科目";
        }
        const cat = (state.categories || []).find(
          (c) => c.id === catId && c.is_deleted !== 1,
        );
        if (!cat) {
          return "差額費用科目不存在";
        }
      }

      const today = new Date().toISOString().split("T")[0];
      const date = opts.date || today;
      const description = formatCreditCardBillDescription({
        billAmount,
        transferAmount,
        expenseAmount,
        note: opts.note,
      });
      const batch = `ccbill-${cardTankId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const fundingSeeds = opts.fundingSeeds ?? [sourceLoc, cardLoc];

      if (transferAmount > 0) {
        get().transferBetweenTanks(sourceTankId, cardTankId, transferAmount, {
          categoryId: "system-payoff",
          description,
          date,
          currency: sourceTank.currency,
          id: `${batch}-xfer`,
          allowCreditCard: true,
          fundingSeeds,
        });
      }

      if (expenseAmount > 0) {
        // Ensure debit funding is in store for balance bump on expense.
        if (opts.fundingSeeds?.length) {
          const seeded = mergeFundingSeeds(
            get().fundingLocations || [],
            fundingSeeds,
          );
          if (seeded !== get().fundingLocations) {
            set({ fundingLocations: seeded });
          }
        }
        get().saveTransaction({
          id: `${batch}-exp`,
          date,
          category_id: String(opts.expenseCategoryId),
          amount: -expenseAmount,
          source_funding_id: sourceTankId,
          dest_funding_id: null,
          description,
          currency: sourceTank.currency,
          exchange_rate: 1,
          is_deleted: 0,
        });
      }

      return null;
    },

    renameTank: (id, newName) => {
      const list = (get().fundingLocations || []).map((l) =>
        l.id === id ? { ...l, name: newName, updated_at: Date.now() } : l,
      );
      set({ fundingLocations: list });
      requestSyncOnWrite();
    },
    updateTank: (id, patch) => {
      const locs = get().fundingLocations || [];
      const target = locs.find((l) => l.id === id);
      if (!target || target.is_deleted === 1) {
        return "找不到指定帳戶";
      }
      if (patch.type != null) {
        const typeId = normalizeTankType(patch.type);
        const exists = get().tankTypes.some(
          (d) => d.id === typeId && d.is_deleted !== 1,
        );
        if (!exists) {
          return `水箱類型「${typeId}」不存在`;
        }
      }
      if (
        "card_last4" in patch &&
        patch.card_last4 != null &&
        String(patch.card_last4).trim() !== ""
      ) {
        const digits = String(patch.card_last4).replace(/\D/g, "");
        if (digits.length < 4) {
          return "卡號末四碼須為 4 位數字";
        }
      }
      const nextKind =
        patch.type != null
          ? kindFromLegacyTankType(normalizeTankType(patch.type))
          : target.kind;
      const next: FundingLocation = normalizeFundingLocation({
        ...target,
        name: patch.name != null ? patch.name : target.name,
        kind: nextKind,
        currency: patch.currency != null ? patch.currency : target.currency,
        card_last4:
          "card_last4" in patch
            ? normalizeCardLast4(patch.card_last4)
            : target.card_last4,
        updated_at: Date.now(),
      });
      const err = validateFundingForBank(next, get().banks || []);
      if (err) return err;
      set({
        fundingLocations: locs.map((l) => (l.id === id ? next : l)),
      });
      requestSyncOnWrite();
      return null;
    },
    deleteTank: (id) => {
      get().deleteFundingLocation(id);
    },
    addTankType: (def) => {
      const id = (def.id || "").trim();
      if (!id) return "類型 ID 不可為空";
      if (!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(id)) {
        return "類型 ID 僅能使用英數、底線或連字號，且須以字母開頭";
      }
      const name = (def.name || "").trim();
      if (!name) return "類型名稱不可為空";
      const existing = get().tankTypes.find((d) => d.id === id);
      if (existing && existing.is_deleted !== 1) {
        return `類型 ID「${id}」已存在`;
      }
      const now = Date.now();
      const next = normalizeTankTypeDef({
        ...def,
        id,
        name,
        updated_at: now,
        is_deleted: 0,
      });
      const tankTypes = [...get().tankTypes.filter((d) => d.id !== id), next];
      set({ tankTypes });
      requestSyncOnWrite();
      return null;
    },
    updateTankType: (id, patch) => {
      const list = get().tankTypes;
      const target = list.find((d) => d.id === id);
      if (!target || target.is_deleted === 1) {
        return `類型「${id}」不存在`;
      }
      if (patch.name != null && !patch.name.trim()) {
        return "類型名稱不可為空";
      }
      const now = Date.now();
      const tankTypes = list.map((d) =>
        d.id === id
          ? normalizeTankTypeDef({
              ...d,
              ...patch,
              name: patch.name != null ? patch.name.trim() : d.name,
              can_payoff:
                patch.can_payoff != null
                  ? patch.can_payoff
                    ? 1
                    : 0
                  : d.can_payoff,
              can_use_for_investment:
                patch.can_use_for_investment != null
                  ? patch.can_use_for_investment
                    ? 1
                    : 0
                  : d.can_use_for_investment,
              updated_at: now,
            })
          : d,
      );
      set({ tankTypes });
      requestSyncOnWrite();
      return null;
    },
    deleteTankType: (id) => {
      const target = get().tankTypes.find((d) => d.id === id);
      if (!target || target.is_deleted === 1) {
        return `類型「${id}」不存在`;
      }
      const views = (get().fundingLocations || [])
        .filter((l) => l.is_deleted !== 1)
        .map(tankMirrorFromFunding);
      const used = countTanksUsingType(id, views);
      if (used > 0) {
        return `仍有 ${used} 個水箱使用此類型，無法刪除`;
      }
      const now = Date.now();
      set({
        tankTypes: get().tankTypes.map((d) =>
          d.id === id ? { ...d, is_deleted: 1, updated_at: now } : d,
        ),
      });
      requestSyncOnWrite();
      return null;
    },
    addCategoryGroup: (group) => {
      set({
        groups: [
          ...get().groups,
          { ...group, updated_at: Date.now(), is_deleted: 0 },
        ],
      });
      requestSyncOnWrite();
    },
    renameCategoryGroup: (id, newName) => {
      const groups = get().groups.map((g) =>
        g.id === id ? { ...g, name: newName, updated_at: Date.now() } : g,
      );
      set({ groups });
      requestSyncOnWrite();
    },
    deleteCategoryGroup: (id) => {
      const now = Date.now();
      const groups = get().groups.map((g) =>
        g.id === id ? { ...g, is_deleted: 1, updated_at: now } : g,
      );
      const categories = get().categories.map((c) =>
        c.group_id === id && c.is_deleted !== 1
          ? { ...c, is_deleted: 1, updated_at: now }
          : c,
      );
      set({ groups, categories });
      requestSyncOnWrite();
    },
    addCategoryItem: (item) => {
      set({
        categories: [
          ...get().categories,
          { ...item, updated_at: Date.now(), is_deleted: 0 },
        ],
      });
      requestSyncOnWrite();
    },
    updateCategoryItem: (id, patch) => {
      let changed = false;
      const categories = get().categories.map((c) => {
        if (c.id !== id) return c;
        const next = { ...c };
        if (patch.name !== undefined) {
          const trimmed = patch.name.trim();
          if (trimmed && trimmed !== c.name) {
            next.name = trimmed;
            changed = true;
          }
        }
        if (patch.type !== undefined && patch.type !== c.type) {
          next.type = patch.type;
          changed = true;
        }
        if (!changed) return c;
        next.updated_at = Date.now();
        return next;
      });
      if (!changed) return;
      set({ categories });
      requestSyncOnWrite();
    },
    renameCategoryItem: (id, newName) => {
      get().updateCategoryItem(id, { name: newName });
    },
    deleteCategoryItem: (id) => {
      const categories = get().categories.map((c) =>
        c.id === id ? { ...c, is_deleted: 1, updated_at: Date.now() } : c,
      );
      set({ categories });
      requestSyncOnWrite();
    },
    moveCategoryItem: (categoryId, targetGroupId) => {
      const planned = planMoveCategoryItem(
        get().categories,
        get().groups,
        categoryId,
        targetGroupId,
      );
      if (!planned.ok) return planned;
      const categories = get().categories.map((c) =>
        c.id === categoryId ? planned.item : c,
      );
      set({ categories });
      requestSyncOnWrite();
      return planned;
    },
  };
}

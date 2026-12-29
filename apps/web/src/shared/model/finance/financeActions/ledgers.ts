import { splitPartyIdSet } from "@/shared/ledger/ledgerMembership";
import { receiptUrlFromReceipts } from "@/shared/ledger/receiptHelpers";
import { resolveRow } from "@/shared/model/finance/financeActions/seedRow";
import type {
  FinanceActions,
  StoreGet,
  StoreSet,
} from "@/shared/model/finance/financeActions/types";
import { seedLedgerCategoriesFromNames } from "@/shared/model/finance/ledgerCategoryTemplate";
import {
  hydrateLedgerSplits,
  primaryPayerUserId,
  validateLedgerSplits,
} from "@/shared/model/finance/ledgerSplits";
import type {
  Ledger,
  LedgerCategory,
  LedgerExpense,
} from "@/shared/model/finance/types";
import {
  normalizeLedgerStatus,
  seedDefaultLedgerCategories,
} from "@/shared/model/finance/types";
import { requestSyncOnWrite } from "@/shared/sync/syncOnWrite";

export function createLedgerActions(
  set: StoreSet,
  get: StoreGet,
): Partial<FinanceActions> {
  return {
    saveLedger: (ledger, opts) => {
      const now = Date.now();
      const ownerUserId = opts?.ownerUserId || ledger.owner_user_id || null;
      const existing = (get().ledgers || []).find((t) => t.id === ledger.id);
      const isCreate = !existing;
      const newLedger: Ledger = {
        ...ledger,
        end_date: ledger.end_date ?? null,
        note: ledger.note ?? null,
        status: normalizeLedgerStatus(ledger.status),
        owner_user_id: ownerUserId,
        sharing_paused: ledger.sharing_paused === 1 ? 1 : 0,
        sharing_paused_at: ledger.sharing_paused_at ?? null,
        updated_at: now,
      };

      let ledgerMembers = get().ledgerMembers || [];
      if (ownerUserId) {
        const without = ledgerMembers.filter(
          (m) => !(m.ledger_id === ledger.id && m.user_id === ownerUserId),
        );
        without.push({
          ledger_id: ledger.id,
          user_id: ownerUserId,
          role: "owner",
          nickname: opts?.ownerNickname ?? null,
          updated_at: now,
        });
        ledgerMembers = without;
      }

      let ledgerCategories = get().ledgerCategories || [];
      const shouldSeed =
        opts?.seedCategories !== false &&
        isCreate &&
        !ledgerCategories.some(
          (c) => c.ledger_id === ledger.id && c.is_deleted !== 1,
        );

      const templateId = opts?.categoryTemplateId;
      const wantsTemplate =
        shouldSeed && templateId != null && String(templateId).trim() !== "";

      if (wantsTemplate) {
        const fromOpts = opts?.categoryTemplateNames;
        const namesFromOpts = Array.isArray(fromOpts)
          ? fromOpts.map((n) => String(n ?? "")).filter((n) => n.trim())
          : null;
        const tpl = (get().ledgerCategoryTemplates || []).find(
          (t) => t.id === templateId && t.is_deleted !== 1,
        );
        const names =
          namesFromOpts && namesFromOpts.length > 0
            ? namesFromOpts
            : tpl?.names;
        if (!names || names.length === 0) {
          return "找不到所選科目範本，請重新選擇或改用系統預設";
        }
        ledgerCategories = [
          ...ledgerCategories.filter((c) => c.ledger_id !== ledger.id),
          ...seedLedgerCategoriesFromNames(ledger.id, names, now),
        ];
      } else if (shouldSeed) {
        ledgerCategories = [
          ...ledgerCategories.filter((c) => c.ledger_id !== ledger.id),
          ...seedDefaultLedgerCategories(ledger.id, now),
        ];
      }

      const ledgers = (get().ledgers || []).filter((t) => t.id !== ledger.id);
      ledgers.push(newLedger);

      set({ ledgers, ledgerMembers, ledgerCategories });
      requestSyncOnWrite();
      return null;
    },

    deleteLedger: (id) => {
      const now = Date.now();
      const ledgers = (get().ledgers || []).map((t) =>
        t.id === id ? { ...t, is_deleted: 1, updated_at: now } : t,
      );
      const ledgerExpenses = (get().ledgerExpenses || []).map((e) =>
        e.ledger_id === id ? { ...e, is_deleted: 1, updated_at: now } : e,
      );
      const ledgerCategories = (get().ledgerCategories || []).map((c) =>
        c.ledger_id === id ? { ...c, is_deleted: 1, updated_at: now } : c,
      );
      set({ ledgers, ledgerExpenses, ledgerCategories });
      requestSyncOnWrite();
    },

    saveLedgerCategory: (cat) => {
      if (!cat.ledger_id) return;
      const ledger = (get().ledgers || []).find((t) => t.id === cat.ledger_id);
      if (ledger && normalizeLedgerStatus(ledger.status) === "closed") return;
      const newCat: LedgerCategory = {
        ...cat,
        updated_at: Date.now(),
      };
      const ledgerCategories = (get().ledgerCategories || []).filter(
        (c) => c.id !== cat.id,
      );
      ledgerCategories.push(newCat);
      set({ ledgerCategories });
      requestSyncOnWrite();
    },

    deleteLedgerCategory: (id) => {
      const state = get();
      const inUse = (state.ledgerExpenses || []).some(
        (e) => e.category_id === id && e.is_deleted !== 1,
      );
      if (inUse) {
        return "尚有明細使用此科目，無法刪除";
      }
      const ledgerCategories = (state.ledgerCategories || []).map((c) =>
        c.id === id ? { ...c, is_deleted: 1, updated_at: Date.now() } : c,
      );
      set({ ledgerCategories });
      requestSyncOnWrite();
      return null;
    },

    saveLedgerExpense: (exp, ledgerSeed) => {
      const ledger = resolveRow(get().ledgers || [], exp.ledger_id, ledgerSeed);
      if (ledger && normalizeLedgerStatus(ledger.status) === "closed") return;
      const entryType = exp.entry_type === "income" ? "income" : "expense";
      const amountTwd = Math.abs(exp.amount_twd) || 0;
      const feeTwd = entryType === "income" ? 0 : Math.abs(exp.fee_twd) || 0;
      const { pay_splits, cost_shares } = hydrateLedgerSplits({
        entry_type: entryType,
        amount_twd: amountTwd,
        fee_twd: feeTwd,
        payer_user_id: exp.payer_user_id,
        pay_splits: exp.pay_splits,
        cost_shares: entryType === "income" ? [] : exp.cost_shares,
      });
      const memberIds = splitPartyIdSet(
        get().ledgerMembers,
        get().ledgerParticipants,
        exp.ledger_id,
      );
      if (
        validateLedgerSplits({
          entry_type: entryType,
          amount_twd: amountTwd,
          fee_twd: feeTwd,
          pay_splits,
          cost_shares,
          memberIds: memberIds.size > 0 ? memberIds : null,
        })
      ) {
        return;
      }
      const primaryId =
        primaryPayerUserId(pay_splits) ||
        (typeof exp.payer_user_id === "string" && exp.payer_user_id
          ? exp.payer_user_id
          : null);
      const newExp: LedgerExpense = {
        ...exp,
        entry_type: entryType,
        amount_twd: amountTwd,
        amount_foreign: Math.abs(exp.amount_foreign) || 0,
        fee_twd: feeTwd,
        foreign_currency: exp.foreign_currency || null,
        description: exp.description ?? null,
        payer:
          typeof exp.payer === "string" && exp.payer.trim()
            ? exp.payer.trim()
            : null,
        payer_user_id: primaryId,
        pay_splits,
        cost_shares,
        created_by:
          typeof exp.created_by === "string" && exp.created_by
            ? exp.created_by
            : null,
        receipts: Array.isArray(exp.receipts) ? exp.receipts : [],
        receipt_url:
          receiptUrlFromReceipts(
            exp.ledger_id,
            exp.id,
            Array.isArray(exp.receipts) ? exp.receipts : [],
          ) ??
          exp.receipt_url ??
          null,
        voice_note_url: exp.voice_note_url ?? null,
        source:
          Array.isArray(exp.receipts) && exp.receipts.length > 0
            ? "receipt"
            : exp.source === "voice"
              ? "voice"
              : exp.source === "receipt"
                ? "manual"
                : exp.source || "manual",
        settled_tx_id: exp.settled_tx_id ?? null,
        updated_at: Date.now(),
      };
      const ledgerExpenses = (get().ledgerExpenses || []).filter(
        (e) => e.id !== exp.id,
      );
      ledgerExpenses.push(newExp);
      set({ ledgerExpenses });
      requestSyncOnWrite();
    },

    deleteLedgerExpense: (id, seed, ledgerSeed) => {
      const state = get();
      const list = state.ledgerExpenses || [];
      const idx = list.findIndex((e) => e.id === id);
      const existing =
        idx >= 0
          ? list[idx]
          : seed?.id === id && seed.is_deleted !== 1
            ? seed
            : undefined;
      if (!existing || existing.is_deleted === 1) return;

      const ledger = resolveRow(
        state.ledgers || [],
        existing.ledger_id,
        ledgerSeed,
      );
      if (ledger && normalizeLedgerStatus(ledger.status) === "closed") return;

      const now = Date.now();
      const tomb: LedgerExpense = {
        ...existing,
        is_deleted: 1,
        receipts: [],
        receipt_url: null,
        source: existing.source === "receipt" ? "manual" : existing.source,
        updated_at: now,
      };
      const ledgerExpenses = [...list];
      if (idx >= 0) ledgerExpenses[idx] = tomb;
      else ledgerExpenses.push(tomb);
      set({ ledgerExpenses });
      requestSyncOnWrite();
    },

    replaceLedgerMembers: (ledgerId, members) => {
      const others = (get().ledgerMembers || []).filter(
        (m) => m.ledger_id !== ledgerId,
      );
      set({ ledgerMembers: [...others, ...members] });
    },

    upsertLedgerMembers: (members) => {
      if (!members.length) return;
      const map = new Map(
        (get().ledgerMembers || []).map((m) => [
          `${m.ledger_id}:${m.user_id}`,
          m,
        ]),
      );
      for (const m of members) {
        const key = `${m.ledger_id}:${m.user_id}`;
        const prev = map.get(key);
        if (!prev || m.updated_at >= prev.updated_at) {
          map.set(key, m);
        }
      }
      set({ ledgerMembers: Array.from(map.values()) });
    },

    replaceLedgerParticipants: (ledgerId, participants) => {
      const others = (get().ledgerParticipants || []).filter(
        (p) => p.ledger_id !== ledgerId,
      );
      set({ ledgerParticipants: [...others, ...participants] });
    },

    upsertLedgerParticipants: (participants) => {
      if (!participants.length) return;
      const map = new Map(
        (get().ledgerParticipants || []).map((p) => [
          `${p.ledger_id}:${p.id}`,
          p,
        ]),
      );
      for (const p of participants) {
        const key = `${p.ledger_id}:${p.id}`;
        const prev = map.get(key);
        if (!prev || p.updated_at >= prev.updated_at) {
          map.set(key, p);
        }
      }
      set({ ledgerParticipants: Array.from(map.values()) });
    },

    closeLedger: (id, actorUserId, seed) => {
      const state = get();
      const existing = (state.ledgers || []).find(
        (t) => t.id === id && t.is_deleted !== 1,
      );
      const ledger =
        existing ??
        (seed?.id === id && seed.is_deleted !== 1 ? seed : undefined);
      if (!ledger) return "找不到共享帳本";
      if (normalizeLedgerStatus(ledger.status) === "closed") {
        return "帳本已關閉";
      }

      const ownerId = ledger.owner_user_id;
      const members = (state.ledgerMembers || []).filter(
        (m) => m.ledger_id === id,
      );
      const actorRole = actorUserId
        ? members.find((m) => m.user_id === actorUserId)?.role
        : undefined;
      const isOwner =
        (actorUserId && ownerId && actorUserId === ownerId) ||
        actorRole === "owner" ||
        (!ownerId && members.length === 0);
      if (actorUserId && !isOwner) {
        return "僅帳本擁有者可關閉帳本";
      }

      const now = Date.now();
      const endDate = ledger.end_date || new Date().toISOString().slice(0, 10);
      const closed = {
        ...ledger,
        status: "closed" as const,
        end_date: endDate,
        updated_at: now,
      };
      set({
        ledgers: [...(state.ledgers || []).filter((t) => t.id !== id), closed],
      });
      requestSyncOnWrite();
      return null;
    },

    reopenLedger: (id, actorUserId, seed) => {
      const state = get();
      const existing = (state.ledgers || []).find(
        (t) => t.id === id && t.is_deleted !== 1,
      );
      const ledger =
        existing ??
        (seed?.id === id && seed.is_deleted !== 1 ? seed : undefined);
      if (!ledger) return "找不到共享帳本";
      if (normalizeLedgerStatus(ledger.status) !== "closed") {
        return "帳本未關閉";
      }

      const ownerId = ledger.owner_user_id;
      const members = (state.ledgerMembers || []).filter(
        (m) => m.ledger_id === id,
      );
      const actorRole = actorUserId
        ? members.find((m) => m.user_id === actorUserId)?.role
        : undefined;
      const isOwner =
        (actorUserId && ownerId && actorUserId === ownerId) ||
        actorRole === "owner" ||
        (!ownerId && members.length === 0);
      if (actorUserId && !isOwner) {
        return "僅帳本擁有者可重新開啟帳本";
      }

      const now = Date.now();
      const opened = {
        ...ledger,
        status: "open" as const,
        updated_at: now,
      };
      set({
        ledgers: [...(state.ledgers || []).filter((t) => t.id !== id), opened],
      });
      requestSyncOnWrite();
      return null;
    },
  };
}

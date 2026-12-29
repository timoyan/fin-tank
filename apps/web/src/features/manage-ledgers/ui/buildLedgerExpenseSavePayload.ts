import { i18n } from "@/shared/i18n";
import {
  ledgerExpenseCostTwd,
  primaryPayerUserId,
  validateLedgerSplits,
} from "@/shared/model/finance/ledgerSplits";
import type {
  LedgerEntryType,
  LedgerExpense,
  LedgerExpenseSource,
  LedgerMoneySplit,
  LedgerReceiptMeta,
} from "@/shared/model/finance/types";
import { MoneySplitsArraySchema } from "@/shared/validation/schemas/ledgerSplits";
import { safeParseSchema } from "@/shared/validation/schemas/parse";
import { draftsToSplits, type SplitRowDraft } from "./LedgerSplitEditor";
import { convertForeignToTwd, formatTwd } from "./ledgerExpenseFormHelpers";

export type BuildLedgerExpenseSavePayloadInput = {
  ledgerId: string;
  categoryId: string;
  date: string;
  entryType: LedgerEntryType;
  amountTwd: string;
  amountForeign: string;
  foreignCurrency: string;
  feeTwd: string;
  desc: string;
  payRows: SplitRowDraft[];
  shareRows: SplitRowDraft[];
  ratesMap: Record<string, number>;
  multi: boolean;
  memberIds: Set<string> | null;
  userId: string | null | undefined;
  partyLabelFor: (userId: string | null) => string | null;
  editing: LedgerExpense | null;
  draftExpenseId: string;
  receipts: LedgerReceiptMeta[];
  entrySource: LedgerExpenseSource;
  isEditing: boolean;
};

export type BuildLedgerExpenseSavePayloadResult =
  | {
      ok: true;
      expense: Omit<LedgerExpense, "updated_at">;
      /** Submit 路徑若用匯率補出台幣，供 UI 暫時同步（成功後會 clear） */
      appliedTwdDisplay?: string;
    }
  | { ok: false; message: string };

function resolveSource(
  nextReceipts: LedgerReceiptMeta[],
  entrySource: LedgerExpenseSource,
): LedgerExpenseSource {
  if (nextReceipts.length > 0) return "receipt";
  if (entrySource === "voice") return "voice";
  return "manual";
}

const SPLIT_ERR_KEY: Record<string, string> = {
  pay_splits_required: "share:validation.paySplitsRequired",
  pay_splits_sum: "share:validation.paySplitsSum",
  cost_shares_required: "share:validation.costSharesRequired",
  cost_shares_sum: "share:validation.costSharesSum",
  split_user_not_member: "share:validation.splitUserNotMember",
};

/** 純驗證＋組裝；不呼叫 store／不設 flash */
export function buildLedgerExpenseSavePayload(
  input: BuildLedgerExpenseSavePayloadInput,
): BuildLedgerExpenseSavePayloadResult {
  const {
    ledgerId,
    categoryId,
    date,
    entryType,
    amountTwd,
    amountForeign,
    foreignCurrency,
    feeTwd,
    desc,
    payRows,
    shareRows,
    ratesMap,
    multi,
    memberIds,
    userId,
    partyLabelFor,
    editing,
    draftExpenseId,
    receipts,
    entrySource,
    isEditing,
  } = input;

  if (!categoryId) return { ok: false, message: "" };

  const foreign = Number.parseFloat(amountForeign) || 0;
  let twd = Number.parseFloat(amountTwd);
  let appliedTwdDisplay: string | undefined;
  if ((Number.isNaN(twd) || twd === 0) && foreign > 0) {
    const converted = convertForeignToTwd(foreign, foreignCurrency, ratesMap);
    if (converted == null) return { ok: false, message: "" };
    twd = converted;
    appliedTwdDisplay = formatTwd(converted);
  }
  if (Number.isNaN(twd) || twd === 0) return { ok: false, message: "" };

  const fee = entryType === "income" ? 0 : Number.parseFloat(feeTwd) || 0;
  const cost = ledgerExpenseCostTwd({
    entry_type: entryType,
    amount_twd: twd,
    fee_twd: fee,
  });

  let paySplits: LedgerMoneySplit[] = draftsToSplits(payRows);
  let costShares: LedgerMoneySplit[] =
    entryType === "income" ? [] : draftsToSplits(shareRows);

  if (paySplits.length === 0 && (userId || payRows[0]?.user_id)) {
    const uid = payRows[0]?.user_id || userId || "";
    if (uid) paySplits = [{ user_id: uid, amount_twd: cost }];
  }
  if (
    entryType !== "income" &&
    costShares.length === 0 &&
    paySplits.length === 1
  ) {
    costShares = [{ ...paySplits[0] }];
  }
  if (!multi && userId) {
    paySplits = [{ user_id: userId, amount_twd: cost }];
    if (entryType !== "income") {
      costShares = [{ user_id: userId, amount_twd: cost }];
    }
  }

  const payStruct = safeParseSchema(
    MoneySplitsArraySchema,
    paySplits,
    i18n.t("share:validation.paySplitsInvalid"),
  );
  if (!payStruct.ok) {
    return { ok: false, message: payStruct.message };
  }
  const shareStruct = safeParseSchema(
    MoneySplitsArraySchema,
    costShares,
    i18n.t("share:validation.costSharesInvalid"),
  );
  if (!shareStruct.ok) {
    return { ok: false, message: shareStruct.message };
  }
  const err = validateLedgerSplits({
    entry_type: entryType,
    amount_twd: twd,
    fee_twd: fee,
    pay_splits: paySplits,
    cost_shares: costShares,
    memberIds: memberIds && memberIds.size > 0 ? memberIds : null,
  });
  if (err) {
    const key = SPLIT_ERR_KEY[err];
    return {
      ok: false,
      message: key ? i18n.t(key) : i18n.t("share:validation.splitsInvalid"),
    };
  }

  const primaryId = primaryPayerUserId(paySplits);
  const payerLabel = multi
    ? partyLabelFor(primaryId)
    : i18n.t("share:expenseForm.soloLabel");
  const nextReceipts = isEditing ? receipts : [];
  const source = resolveSource(nextReceipts, entrySource);

  return {
    ok: true,
    appliedTwdDisplay,
    expense: {
      id:
        editing?.id ||
        draftExpenseId ||
        `texp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ledger_id: ledgerId,
      date,
      category_id: categoryId,
      entry_type: entryType,
      amount_twd: Math.abs(twd),
      amount_foreign: Math.abs(foreign),
      foreign_currency: foreign > 0 ? foreignCurrency : null,
      fee_twd: Math.abs(fee),
      description: desc.trim() || null,
      payer: payerLabel,
      payer_user_id: primaryId,
      pay_splits: paySplits,
      cost_shares: costShares,
      created_by: editing?.created_by || userId || null,
      receipts: nextReceipts,
      receipt_url: null,
      voice_note_url: editing?.voice_note_url ?? null,
      source,
      settled_tx_id: editing?.settled_tx_id ?? null,
      is_deleted: 0,
    },
  };
}

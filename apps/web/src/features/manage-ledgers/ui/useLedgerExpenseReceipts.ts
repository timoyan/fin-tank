import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { errorMessage } from "@/shared/lib/errorMessage";
import type {
  LedgerEntryType,
  LedgerExpense,
  LedgerExpenseSource,
  LedgerReceiptMeta,
} from "@/shared/model/finance/types";
import { compressReceiptImage } from "../api/compressReceiptImage";
import {
  deleteReceipt,
  fetchReceiptUsage,
  MAX_RECEIPTS_PER_EXPENSE,
  type ReceiptUsage,
  uploadReceipt,
} from "../api/receiptApi";

export type UseLedgerExpenseReceiptsParams = {
  ledgerId: string;
  expenseId: string;
  isEditing: boolean;
  editing: LedgerExpense | null;
  receipts: LedgerReceiptMeta[];
  setReceipts: (next: LedgerReceiptMeta[]) => void;
  entrySource: LedgerExpenseSource;
  setEntrySource: (source: LedgerExpenseSource) => void;
  /** Snapshot fields for metadata sync after upload */
  date: string;
  categoryId: string;
  fallbackCategoryId: string;
  entryType: LedgerEntryType;
  amountTwd: string;
  amountForeign: string;
  feeTwd: string;
  desc: string;
  isIncome: boolean;
  saveLedgerExpense: (exp: Omit<LedgerExpense, "updated_at">) => void;
};

function resolveSource(
  nextReceipts: LedgerReceiptMeta[],
  entrySource: LedgerExpenseSource,
): LedgerExpenseSource {
  if (nextReceipts.length > 0) return "receipt";
  if (entrySource === "voice") return "voice";
  return "manual";
}

export function useLedgerExpenseReceipts({
  ledgerId,
  expenseId,
  isEditing,
  editing,
  receipts,
  setReceipts,
  entrySource,
  setEntrySource,
  date,
  categoryId,
  fallbackCategoryId,
  entryType,
  amountTwd,
  amountForeign,
  feeTwd,
  desc,
  isIncome,
  saveLedgerExpense,
}: UseLedgerExpenseReceiptsParams) {
  const { t } = useTranslation("share");
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [receiptErrorExpenseId, setReceiptErrorExpenseId] = useState(expenseId);
  const [receiptUsage, setReceiptUsage] = useState<ReceiptUsage | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (receiptErrorExpenseId !== expenseId) {
    setReceiptErrorExpenseId(expenseId);
    setReceiptError(null);
  }

  const canAddReceipt =
    receipts.length < MAX_RECEIPTS_PER_EXPENSE &&
    receiptUsage?.receipts_enabled !== false &&
    (receiptUsage == null || receiptUsage.remaining_bytes > 0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const usage = await fetchReceiptUsage();
      if (!cancelled) setReceiptUsage(usage);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleReceiptFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (!navigator.onLine) {
      setReceiptError(t("receipts.offlineUpload"));
      return;
    }
    setReceiptError(null);

    if (!isEditing || !editing) {
      setReceiptError(t("receipts.saveFirstError"));
      return;
    }

    const remaining = MAX_RECEIPTS_PER_EXPENSE - receipts.length;
    if (remaining <= 0) {
      setReceiptError(
        t("receipts.maxCountError", { max: MAX_RECEIPTS_PER_EXPENSE }),
      );
      return;
    }

    setReceiptBusy(true);
    const next = [...receipts];
    try {
      const list = Array.from(files).slice(0, remaining);
      for (const file of list) {
        try {
          const compressed = await compressReceiptImage(file);
          const ext = compressed.contentType === "image/webp" ? "webp" : "jpg";
          const uploaded = await uploadReceipt(
            ledgerId,
            expenseId,
            compressed.blob,
            `receipt.${ext}`,
          );
          next.push({
            id: uploaded.id,
            content_type: uploaded.content_type,
            updated_at: uploaded.updated_at,
          });
          const usage = await fetchReceiptUsage();
          setReceiptUsage(usage);
        } catch (err) {
          setReceiptError(errorMessage(err, t("receipts.oneUploadFailed")));
        }
      }
      setReceipts(next);
      setEntrySource(resolveSource(next, entrySource));
      saveLedgerExpense({
        id: expenseId,
        ledger_id: ledgerId,
        date,
        category_id: categoryId || fallbackCategoryId || "",
        entry_type: entryType,
        amount_twd: Number.parseFloat(amountTwd) || editing.amount_twd,
        amount_foreign:
          Number.parseFloat(amountForeign) || editing.amount_foreign || 0,
        foreign_currency: editing.foreign_currency,
        fee_twd: isIncome ? 0 : Number.parseFloat(feeTwd) || editing.fee_twd,
        description: desc.trim() || editing.description,
        payer: editing.payer,
        payer_user_id: editing.payer_user_id,
        pay_splits: editing.pay_splits,
        cost_shares: editing.cost_shares,
        created_by: editing.created_by,
        receipts: next,
        receipt_url: null,
        voice_note_url: editing.voice_note_url,
        source: resolveSource(next, entrySource),
        settled_tx_id: editing.settled_tx_id,
        is_deleted: 0,
      });
    } finally {
      setReceiptBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDeleteReceipt = async (receiptId: string) => {
    if (!navigator.onLine) {
      setReceiptError(t("receipts.offlineDelete"));
      return;
    }
    setReceiptBusy(true);
    setReceiptError(null);
    try {
      await deleteReceipt(ledgerId, expenseId, receiptId);
      const next = receipts.filter((r) => r.id !== receiptId);
      setReceipts(next);
      setEntrySource(resolveSource(next, entrySource));
      if (editing) {
        saveLedgerExpense({
          ...editing,
          receipts: next,
          receipt_url: null,
          source: resolveSource(next, entrySource),
          is_deleted: 0,
        });
      }
    } catch (err) {
      setReceiptError(errorMessage(err, t("receipts.deleteFailed")));
    } finally {
      setReceiptBusy(false);
    }
  };

  return {
    receiptBusy,
    receiptError,
    receiptUsage,
    canAddReceipt,
    fileInputRef,
    handleReceiptFiles,
    handleDeleteReceipt,
  };
}

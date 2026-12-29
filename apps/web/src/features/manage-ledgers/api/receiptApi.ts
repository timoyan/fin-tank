import { api } from "@/shared/api/apiClient";
import { apiErr } from "@/shared/api/apiErr";
import { i18n } from "@/shared/i18n";
import {
  MAX_RECEIPTS_PER_EXPENSE,
  receiptGetPath,
} from "@/shared/ledger/receiptHelpers";
import type { LedgerReceiptMeta } from "@/shared/model/finance/types";

export { MAX_RECEIPTS_PER_EXPENSE, receiptGetPath };

export type UploadedReceipt = LedgerReceiptMeta & { url: string };

/** Upload one compressed image (multipart field `file`). */
export async function uploadReceipt(
  ledgerId: string,
  expenseId: string,
  file: Blob,
  filename = "receipt.webp",
): Promise<UploadedReceipt> {
  const form = new FormData();
  form.append("file", file, filename);
  try {
    const data = await api
      .post(
        `ledgers/${encodeURIComponent(ledgerId)}/expenses/${encodeURIComponent(expenseId)}/receipts`,
        {
          body: form,
          timeout: 60000,
        },
      )
      .json<{ receipt: UploadedReceipt }>();
    return data.receipt;
  } catch (e) {
    return apiErr(e, i18n.t("share:receipts.uploadFailed"));
  }
}

/** Authenticated image URL (same-origin; cookie credentials). */
export function receiptImageUrl(
  ledgerId: string,
  expenseId: string,
  receiptId: string,
): string {
  return receiptGetPath(ledgerId, expenseId, receiptId);
}

export async function deleteReceipt(
  ledgerId: string,
  expenseId: string,
  receiptId: string,
): Promise<void> {
  try {
    await api
      .delete(
        `ledgers/${encodeURIComponent(ledgerId)}/expenses/${encodeURIComponent(expenseId)}/receipts/${encodeURIComponent(receiptId)}`,
      )
      .json();
  } catch (e) {
    return apiErr(e, i18n.t("share:receipts.deleteFailed"));
  }
}

/** Prefix-delete all R2 objects for an expense (soft-delete cascade). */
export async function deleteAllReceipts(
  ledgerId: string,
  expenseId: string,
): Promise<{ deleted: number; errors: number }> {
  try {
    return await api
      .delete(
        `ledgers/${encodeURIComponent(ledgerId)}/expenses/${encodeURIComponent(expenseId)}/receipts`,
      )
      .json<{ deleted: number; errors: number; success: boolean }>();
  } catch (e) {
    return apiErr(e, i18n.t("share:receipts.clearFailed"));
  }
}

export type ReceiptUsage = {
  year_month: string;
  used_bytes: number;
  limit_bytes: number;
  remaining_bytes: number;
  receipts_enabled: boolean;
};

export async function fetchReceiptUsage(): Promise<ReceiptUsage | null> {
  try {
    return await api.get("receipts/usage").json<ReceiptUsage>();
  } catch {
    return null;
  }
}

export function formatReceiptQuota(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

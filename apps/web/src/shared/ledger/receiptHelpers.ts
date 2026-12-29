import { i18n } from "@/shared/i18n";
import type { LedgerReceiptMeta } from "@/shared/model/finance/types";

export const MAX_RECEIPTS_PER_EXPENSE = 8;

/** Build authenticated GET path for a receipt (stored in receipt_url for compat). */
/** 收據圖的替代文字。有日期、科目或備註時寫進去，多張時標第幾張。 */
export function receiptImageAlt(
  index: number,
  total: number,
  detail?: string,
): string {
  const base =
    total > 1
      ? i18n.t("share:receipts.altNumbered", { n: index + 1 })
      : i18n.t("share:receipts.altSingle");
  const extra = detail?.replace(/\s+/g, " ").trim();
  return extra
    ? i18n.t("share:receipts.altWithDetail", { base, detail: extra })
    : base;
}

export function receiptGetPath(
  ledgerId: string,
  expenseId: string,
  receiptId: string,
): string {
  return `/api/receipt-image/${encodeURIComponent(ledgerId)}/${encodeURIComponent(expenseId)}/${encodeURIComponent(receiptId)}`;
}

function parseReceiptsJson(raw: unknown): LedgerReceiptMeta[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const o = item as Record<string, unknown>;
        const id = typeof o.id === "string" ? o.id.trim() : "";
        if (!id) return null;
        const content_type =
          typeof o.content_type === "string" && o.content_type
            ? o.content_type
            : "image/jpeg";
        const updated_at =
          typeof o.updated_at === "number" && Number.isFinite(o.updated_at)
            ? o.updated_at
            : Date.now();
        return { id, content_type, updated_at } satisfies LedgerReceiptMeta;
      })
      .filter((x): x is LedgerReceiptMeta => x != null)
      .slice(0, MAX_RECEIPTS_PER_EXPENSE);
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      return parseReceiptsJson(JSON.parse(raw));
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Hydrate receipts from `receipts` / `receipts_json`, falling back to legacy
 * single `receipt_url` as a virtual `legacy` meta entry.
 */
export function normalizeLedgerReceipts(input: {
  receipts?: unknown;
  receipts_json?: unknown;
  receipt_url?: unknown;
  updated_at?: unknown;
}): LedgerReceiptMeta[] {
  const fromArray = parseReceiptsJson(input.receipts);
  if (fromArray.length > 0) return fromArray;
  const fromJson = parseReceiptsJson(input.receipts_json);
  if (fromJson.length > 0) return fromJson;

  const url =
    typeof input.receipt_url === "string" && input.receipt_url.trim()
      ? input.receipt_url.trim()
      : null;
  if (!url) return [];

  const updated_at =
    typeof input.updated_at === "number" && Number.isFinite(input.updated_at)
      ? input.updated_at
      : Date.now();
  // Prefer id from known GET paths; else synthetic legacy id
  const m =
    url.match(/\/receipt-image\/[^/]+\/[^/]+\/([^/?#]+)/) ||
    url.match(/\/receipts\/([^/?#]+)/);
  const id = m?.[1] ? decodeURIComponent(m[1]) : "legacy";
  return [{ id, content_type: "image/jpeg", updated_at }];
}

/** Compat receipt_url = first receipt GET path (or null). */
export function receiptUrlFromReceipts(
  ledgerId: string,
  expenseId: string,
  receipts: LedgerReceiptMeta[],
): string | null {
  const first = receipts[0];
  if (!first) return null;
  return receiptGetPath(ledgerId, expenseId, first.id);
}

export function serializeReceiptsJson(
  receipts: LedgerReceiptMeta[],
): string | null {
  if (!receipts.length) return null;
  return JSON.stringify(receipts);
}

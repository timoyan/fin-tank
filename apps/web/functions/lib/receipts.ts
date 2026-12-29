/** Shared ledger receipt constants + R2 helpers */

export const MAX_RECEIPTS_PER_EXPENSE = 8;
export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5 MiB hard limit
export const ALLOWED_RECEIPT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export type ReceiptMeta = {
  id: string;
  content_type: string;
  updated_at: number;
};

export function receiptObjectKey(
  ledgerId: string,
  expenseId: string,
  receiptId: string,
): string {
  return `${ledgerId}/${expenseId}/${receiptId}`;
}

export function receiptPrefix(ledgerId: string, expenseId: string): string {
  return `${ledgerId}/${expenseId}/`;
}

export function receiptGetPath(
  ledgerId: string,
  expenseId: string,
  receiptId: string,
): string {
  return `/api/receipt-image/${encodeURIComponent(ledgerId)}/${encodeURIComponent(expenseId)}/${encodeURIComponent(receiptId)}`;
}

/** Legacy nested path (still served for old receipt_url values). */
export function receiptGetPathLegacy(
  ledgerId: string,
  expenseId: string,
  receiptId: string,
): string {
  return `/api/ledgers/${encodeURIComponent(ledgerId)}/expenses/${encodeURIComponent(expenseId)}/receipts/${encodeURIComponent(receiptId)}`;
}

/** Build image Response from R2 object (inline display). */
export function receiptImageResponse(obj: R2ObjectBody): Response {
  const headers = new Headers();
  const ct =
    obj.httpMetadata?.contentType ||
    obj.customMetadata?.content_type ||
    "application/octet-stream";
  headers.set("Content-Type", ct);
  headers.set("Cache-Control", "private, max-age=3600");
  headers.set("Content-Disposition", 'inline; filename="receipt-image"');
  if (obj.httpEtag) headers.set("ETag", obj.httpEtag);
  return new Response(obj.body, { status: 200, headers });
}

/** Count objects under expense prefix (authoritative for upload cap). */
export async function countReceiptObjects(
  bucket: R2Bucket,
  ledgerId: string,
  expenseId: string,
): Promise<number> {
  const prefix = receiptPrefix(ledgerId, expenseId);
  let count = 0;
  let cursor: string | undefined;
  do {
    const listed = await bucket.list({ prefix, cursor, limit: 100 });
    count += listed.objects.length;
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);
  return count;
}

/** Best-effort: list + delete all objects under expense prefix. */
export async function deleteReceiptPrefix(
  bucket: R2Bucket,
  ledgerId: string,
  expenseId: string,
): Promise<{ deleted: number; errors: number }> {
  const prefix = receiptPrefix(ledgerId, expenseId);
  let deleted = 0;
  let errors = 0;
  let cursor: string | undefined;
  do {
    const listed = await bucket.list({ prefix, cursor, limit: 100 });
    for (const obj of listed.objects) {
      try {
        await bucket.delete(obj.key);
        deleted++;
      } catch {
        errors++;
      }
    }
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);
  return { deleted, errors };
}

export function normalizeContentType(raw: string | null | undefined): string {
  const t = (raw || "").split(";")[0]?.trim().toLowerCase() || "";
  if (ALLOWED_RECEIPT_TYPES.has(t)) return t;
  return "";
}

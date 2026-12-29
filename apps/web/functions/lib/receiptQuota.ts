/** Receipt upload kill-switch + per-user monthly byte quota. */

export const RECEIPT_MONTHLY_QUOTA_BYTES = 200 * 1024 * 1024; // 200 MiB

export function isReceiptsEnabled(
  raw: string | undefined | null | boolean,
): boolean {
  if (raw === false) return false;
  if (raw === true || raw == null || raw === "") return true;
  const v = String(raw).trim().toLowerCase();
  return !(v === "false" || v === "0" || v === "off" || v === "no");
}

/** UTC calendar month key `YYYY-MM`. */
export function utcYearMonth(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export async function getReceiptUploadBytes(
  db: D1Database,
  userId: string,
  yearMonth = utcYearMonth(),
): Promise<number> {
  const row = await db
    .prepare(
      `SELECT bytes_uploaded FROM receipt_upload_usage
       WHERE user_id = ? AND year_month = ? LIMIT 1`,
    )
    .bind(userId, yearMonth)
    .first<{ bytes_uploaded: number }>();
  return row?.bytes_uploaded ?? 0;
}

export type ReceiptQuotaCheck =
  | { ok: true; used: number; limit: number; remaining: number }
  | {
      ok: false;
      used: number;
      limit: number;
      remaining: number;
      reason: "quota_exceeded";
    };

export async function checkReceiptUploadQuota(
  db: D1Database,
  userId: string,
  addBytes: number,
  limit = RECEIPT_MONTHLY_QUOTA_BYTES,
  yearMonth = utcYearMonth(),
): Promise<ReceiptQuotaCheck> {
  const used = await getReceiptUploadBytes(db, userId, yearMonth);
  const remaining = Math.max(0, limit - used);
  if (addBytes > remaining) {
    return { ok: false, used, limit, remaining, reason: "quota_exceeded" };
  }
  return { ok: true, used, limit, remaining };
}

/** Increment after successful R2 PUT. Does not refund on delete. */
export async function recordReceiptUploadBytes(
  db: D1Database,
  userId: string,
  addBytes: number,
  yearMonth = utcYearMonth(),
): Promise<void> {
  if (addBytes <= 0) return;
  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO receipt_upload_usage (user_id, year_month, bytes_uploaded, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, year_month) DO UPDATE SET
         bytes_uploaded = bytes_uploaded + excluded.bytes_uploaded,
         updated_at = excluded.updated_at`,
    )
    .bind(userId, yearMonth, addBytes, now)
    .run();
}

export function formatBytesShort(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

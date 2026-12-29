/** A watermark this far ahead of the device clock is not a real sync time. */
export const SYNC_WATERMARK_FUTURE_SKEW_MS = 5 * 60 * 1000;

/**
 * Keep a usable `last_sync_time`. A future value makes every new write look
 * already synced, so it is neither pushed nor stored. Reset those to 0.
 */
export function saneSyncWatermark(ts: unknown, now = Date.now()): number {
  const n = typeof ts === "number" ? ts : Number(ts);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (n > now + SYNC_WATERMARK_FUTURE_SKEW_MS) return 0;
  return n;
}

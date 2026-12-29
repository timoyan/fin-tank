/** Client clocks may run a little fast. Far-future stamps must not win LWW forever. */
export const SYNC_FUTURE_SKEW_MS = 5 * 60 * 1000;

export function clampClientUpdatedAt(raw: unknown, now = Date.now()): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n) || n <= 0) return now;
  if (n > now + SYNC_FUTURE_SKEW_MS) return now;
  return Math.floor(n);
}

export function clampChangeUpdatedAt(
  changes: Record<string, unknown>,
  now = Date.now(),
): void {
  for (const val of Object.values(changes)) {
    if (!Array.isArray(val)) continue;
    for (const row of val) {
      if (!row || typeof row !== "object") continue;
      const rec = row as { updated_at?: unknown };
      const raw = rec.updated_at;
      if (typeof raw !== "number" || !Number.isFinite(raw)) {
        rec.updated_at = now;
        continue;
      }
      rec.updated_at = clampClientUpdatedAt(raw, now);
    }
  }
}

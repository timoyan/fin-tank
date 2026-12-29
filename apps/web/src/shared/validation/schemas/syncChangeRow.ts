import * as v from "valibot";

/** Mirror of `functions/lib/schemas/syncChangeRow`. */
export const SyncChangeRowBaseSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1)),
  updated_at: v.number(),
  is_deleted: v.optional(v.union([v.literal(0), v.literal(1), v.boolean()])),
});

export type SyncChangeRowBase = v.InferOutput<typeof SyncChangeRowBaseSchema>;

export function filterValidChangeRows<T = Record<string, unknown>>(
  rows: unknown,
): { kept: T[]; skipped: number } {
  if (!Array.isArray(rows)) {
    return { kept: [], skipped: 0 };
  }
  const kept: T[] = [];
  let skipped = 0;
  for (const row of rows) {
    const result = v.safeParse(SyncChangeRowBaseSchema, row);
    if (result.success) {
      kept.push(row as T);
    } else {
      skipped += 1;
    }
  }
  return { kept, skipped };
}

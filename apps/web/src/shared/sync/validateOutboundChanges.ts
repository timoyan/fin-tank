import { filterValidChangeRows } from "@/shared/validation/schemas/syncChangeRow";

/** Filter outbound sync `changes` arrays before POST (FR-007／FR-010). Silent skip. */
export function filterOutboundChanges(changes: Record<string, unknown>): {
  changes: Record<string, unknown>;
  skipped: number;
} {
  const next: Record<string, unknown> = { ...changes };
  let skipped = 0;
  for (const [key, value] of Object.entries(next)) {
    if (!Array.isArray(value)) continue;
    const result = filterValidChangeRows(value);
    next[key] = result.kept;
    skipped += result.skipped;
  }
  return { changes: next, skipped };
}

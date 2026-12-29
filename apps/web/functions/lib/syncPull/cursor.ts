export interface SyncCursorV2 {
  v: 2;
  i: number;
  u: number;
  id: string;
  /** Scope that built the query list; omit on legacy cursors */
  s?: "all" | "personal" | "ledgers";
}

/**
 * Parses a cursor string from the query param.
 * Returns valid SyncCursorV2 or null if unrecognized / v1 / invalid.
 */
export function parseSyncCursor(
  cursorStr: string | null | undefined,
): SyncCursorV2 | null {
  if (!cursorStr || typeof cursorStr !== "string") {
    return null;
  }
  const raw = cursorStr.trim();
  if (!raw) return null;

  try {
    let decoded = raw;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      // ignore decode error and use raw
    }
    const parsed = JSON.parse(decoded);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      parsed.v === 2 &&
      typeof parsed.i === "number" &&
      Number.isInteger(parsed.i) &&
      parsed.i >= 0 &&
      typeof parsed.u === "number" &&
      Number.isFinite(parsed.u) &&
      typeof parsed.id === "string" &&
      parsed.id.length > 0
    ) {
      const scope = parsed.s;
      const s =
        scope === "all" || scope === "personal" || scope === "ledgers"
          ? scope
          : undefined;
      return {
        v: 2,
        i: parsed.i,
        u: parsed.u,
        id: parsed.id,
        ...(s ? { s } : {}),
      };
    }
  } catch {
    // parse failed (e.g. v1 cursor "0:1000")
    return null;
  }
  return null;
}

/**
 * Serializes a SyncCursorV2 into a URL-safe compact string.
 */
export function serializeSyncCursor(cursor: SyncCursorV2): string {
  return encodeURIComponent(
    JSON.stringify({
      v: 2,
      i: cursor.i,
      u: cursor.u,
      id: cursor.id,
      ...(cursor.s ? { s: cursor.s } : {}),
    }),
  );
}

/**
 * Deterministic sort key getter for keyset pagination.
 * Per contracts/sync-pull.md:
 * - ledgerMembers: ledger_id:user_id
 * - portfolioMembers: book_id:user_id
 * - all other tables: row.id
 */
export function getSortKeyForTable(
  dataKey: string,
  row: Record<string, unknown>,
): string {
  if (dataKey === "ledgerMembers") {
    return `${String(row.ledger_id ?? "")}:${String(row.user_id ?? "")}`;
  }
  if (dataKey === "portfolioMembers") {
    return `${String(row.book_id ?? "")}:${String(row.user_id ?? "")}`;
  }
  return String(row.id ?? "");
}

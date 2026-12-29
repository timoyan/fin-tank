import type { SyncScope } from "#fn/syncScope";
import type { SyncCursorV2 } from "./cursor";

/**
 * Cursor table index `i` is relative to this request's query list.
 * Drop cursors from another scope or past the end (would skip tables / empty pull).
 */
export function resolveSyncCursorForRequest(
  cursor: SyncCursorV2 | null,
  scope: SyncScope,
  queryCount: number,
): SyncCursorV2 | null {
  if (!cursor) return null;
  if (cursor.s != null && cursor.s !== scope) return null;
  if (cursor.i >= queryCount) return null;
  return cursor;
}

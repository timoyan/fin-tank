import { normalizeTxKind } from "@/shared/model/finance/portfolio";
import type { Transaction } from "@/shared/model/finance/types";

export type { MonthGridCell } from "@/shared/lib/monthCalendar";
export {
  buildMonthGrid,
  clampMonthToYear,
  defaultCalendarMonth,
  formatCalendarMonthLabel,
  shiftCalendarMonth,
} from "@/shared/lib/monthCalendar";

/** 日曆口徑：排除軟刪、buy/sell、系統／初始化科目；保留轉帳 */
export function isSpendCalendarTx(
  tx: Transaction,
  excludedCategoryIds: Set<string>,
): boolean {
  if (tx.is_deleted === 1) return false;
  const kind = normalizeTxKind(tx);
  if (kind === "buy" || kind === "sell") return false;
  if (excludedCategoryIds.has(tx.category_id)) return false;
  return true;
}

/** 選定月內通過口徑的交易，依日期分桶（同日 updated_at 降序） */
export function groupSpendCalendarTxs(
  txs: Transaction[],
  excludedCategoryIds: Set<string>,
  yearMonth: string,
): Map<string, Transaction[]> {
  const map = new Map<string, Transaction[]>();
  for (const tx of txs) {
    if (!isSpendCalendarTx(tx, excludedCategoryIds)) continue;
    if (!tx.date.startsWith(yearMonth)) continue;
    const list = map.get(tx.date);
    if (list) list.push(tx);
    else map.set(tx.date, [tx]);
  }
  for (const list of map.values()) {
    list.sort((a, b) => (b.updated_at || 0) - (a.updated_at || 0));
  }
  return map;
}

import { i18n } from "@/shared/i18n";
import type { Transaction } from "@/shared/model/finance/types";
import type { RecentCashDisplay } from "./RecentTxList";

export type MonthCashRow = {
  id: string;
  date: string;
  summary: string;
  amount: number;
  currency: string;
};

function byNearest(a: MonthCashRow, b: MonthCashRow): number {
  return b.date.localeCompare(a.date) || b.id.localeCompare(a.id);
}

/**
 * Month cash table: union store month rows with stats/recent (`specs/095-dashboard-recent-api.md`).
 * Server-only writes (e.g. MCP) appear via recent after personal_dirty invalidate
 * even when the local store still has older synced rows.
 */
export function buildDashboardMonthCashRows(
  monthKey: string,
  transactions: readonly Transaction[],
  recentCashTx: readonly RecentCashDisplay[],
  categoryName: ReadonlyMap<string, string>,
  uncategorizedLabel?: string,
): MonthCashRow[] {
  const fallbackLabel =
    uncategorizedLabel ??
    i18n.t("fallback.uncategorized", {
      ns: "dashboard",
      defaultValue: "未分類",
    });
  const map = new Map<string, MonthCashRow>();

  for (const tx of transactions) {
    if (tx.is_deleted === 1) continue;
    if (!tx.date.startsWith(monthKey)) continue;
    if (tx.kind && tx.kind !== "cash") continue;
    const note = (tx.description || "").trim();
    const cat = categoryName.get(tx.category_id) || "";
    map.set(tx.id, {
      id: tx.id,
      date: tx.date,
      summary: note || cat || fallbackLabel,
      amount: tx.amount,
      currency: tx.currency,
    });
  }

  for (const tx of recentCashTx) {
    if (!tx.date.startsWith(monthKey)) continue;
    const kind = tx.kind ?? "cash";
    if (kind !== "cash") continue;
    const note = (tx.description || "").trim();
    const cat =
      (tx.category_name || "").trim() ||
      categoryName.get(tx.category_id || "") ||
      "";
    map.set(tx.id, {
      id: tx.id,
      date: tx.date,
      summary: note || cat || fallbackLabel,
      amount: tx.amount,
      currency: tx.currency,
    });
  }

  return [...map.values()].sort(byNearest);
}

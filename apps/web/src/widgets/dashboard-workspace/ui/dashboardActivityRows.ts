import { i18n } from "@/shared/i18n";
import {
  type DashboardInvestTxRow,
  isPersonalInvestmentTransaction,
} from "@/shared/model/finance/portfolio";
import type { Transaction } from "@/shared/model/finance/types";
import type { RecentCashDisplay } from "./RecentTxList";

export type ActivityFilter = "all" | "expense" | "income" | "invest";

export type DashboardActivityRow = {
  id: string;
  date: string;
  summary: string;
  categoryLabel: string;
  tankLabel: string | null;
  amount: number;
  currency: string;
  filterKind: "expense" | "income" | "invest";
};

export type BuildDashboardActivityRowsInput = {
  monthKey: string;
  transactions: readonly Transaction[];
  recentCashTx: readonly RecentCashDisplay[];
  recentInvestTx: readonly DashboardInvestTxRow[];
  categoryName: ReadonlyMap<string, string>;
  tankNameMap: ReadonlyMap<string, string>;
  uncategorizedLabel?: string;
  investLabel?: string;
};

function byNearest(a: DashboardActivityRow, b: DashboardActivityRow): number {
  return b.date.localeCompare(a.date) || b.id.localeCompare(a.id);
}

/**
 * Unify current-month cash transactions and personal investment activity
 * from both the local Zustand store and GET /api/stats/recent.
 */
export function buildDashboardActivityRows(
  input: BuildDashboardActivityRowsInput,
): DashboardActivityRow[] {
  const {
    monthKey,
    transactions,
    recentCashTx,
    recentInvestTx,
    categoryName,
    tankNameMap,
  } = input;

  const fallbackUncategorized =
    input.uncategorizedLabel ??
    i18n.t("fallback.uncategorized", {
      ns: "dashboard",
      defaultValue: "未分類",
    });
  const fallbackInvest =
    input.investLabel ??
    i18n.t("cash.investLabel", {
      ns: "dashboard",
      defaultValue: "投資",
    });

  const normalizedMonth = monthKey.replace(".", "-");
  const rows = new Map<string, DashboardActivityRow>();

  for (const tx of transactions) {
    if (tx.is_deleted === 1) continue;
    if (!tx.date.startsWith(normalizedMonth)) continue;

    const tankLabel = tankNameMap.get(tx.source_funding_id) ?? null;
    const isInvest = isPersonalInvestmentTransaction(tx);
    const note = (tx.description || "").trim();

    if (isInvest) {
      const cat = (categoryName.get(tx.category_id) || "").trim();
      rows.set(tx.id, {
        id: tx.id,
        date: tx.date,
        summary: note || cat || fallbackInvest,
        categoryLabel: cat || fallbackInvest,
        tankLabel,
        amount: tx.amount,
        currency: tx.currency || "TWD",
        filterKind: "invest",
      });
      continue;
    }

    const cat = (categoryName.get(tx.category_id) || "").trim();
    rows.set(tx.id, {
      id: tx.id,
      date: tx.date,
      summary: note || cat || fallbackUncategorized,
      categoryLabel: cat || fallbackUncategorized,
      tankLabel,
      amount: tx.amount,
      currency: tx.currency || "TWD",
      filterKind: tx.amount < 0 ? "expense" : "income",
    });
  }

  for (const tx of recentCashTx) {
    if (!tx.date.startsWith(normalizedMonth)) continue;
    const kind = tx.kind ?? "cash";
    if (kind !== "cash") continue;

    const existing = rows.get(tx.id);
    const note = (tx.description || "").trim();
    const cat =
      (tx.category_name || "").trim() ||
      (categoryName.get(tx.category_id || "") || "").trim();
    const tankLabel =
      (tx.funding_name || "").trim() ||
      tankNameMap.get(tx.source_funding_id || "") ||
      existing?.tankLabel ||
      null;
    rows.set(tx.id, {
      id: tx.id,
      date: tx.date,
      summary: note || cat || fallbackUncategorized,
      categoryLabel: cat || existing?.categoryLabel || fallbackUncategorized,
      tankLabel,
      amount: tx.amount,
      currency: tx.currency || "TWD",
      filterKind: tx.amount < 0 ? "expense" : "income",
    });
  }

  for (const tx of recentInvestTx) {
    if (!tx.date.startsWith(normalizedMonth)) continue;
    const existing = rows.get(tx.id);
    const kindLabel = (tx.kindLabel || "").trim();
    const instrument = (tx.instrumentLabel || "").trim();
    const summaryParts = [kindLabel, instrument].filter(Boolean);
    const summary =
      summaryParts.join(" ") || existing?.summary || fallbackInvest;
    const tankLabel =
      (tx.funding_name || "").trim() ||
      tankNameMap.get(tx.source_funding_id || "") ||
      existing?.tankLabel ||
      null;
    rows.set(tx.id, {
      id: tx.id,
      date: tx.date,
      summary,
      categoryLabel: kindLabel || existing?.categoryLabel || fallbackInvest,
      tankLabel,
      amount: tx.amount,
      currency: tx.currency || "TWD",
      filterKind: "invest",
    });
  }

  return [...rows.values()].sort(byNearest);
}

export function filterDashboardActivityRows(
  rows: readonly DashboardActivityRow[],
  filter: ActivityFilter,
): DashboardActivityRow[] {
  if (filter === "all") return [...rows];
  return rows.filter((row) => row.filterKind === filter);
}

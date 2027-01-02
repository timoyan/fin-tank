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

type ActivityRowContext = {
  categoryName: ReadonlyMap<string, string>;
  tankNameMap: ReadonlyMap<string, string>;
  fallbackUncategorized: string;
  fallbackInvest: string;
};

function trimText(value: string | null | undefined): string {
  return (value || "").trim();
}

function byNearest(a: DashboardActivityRow, b: DashboardActivityRow): number {
  return b.date.localeCompare(a.date) || b.id.localeCompare(a.id);
}

function buildStoreTxRow(
  tx: Transaction,
  ctx: ActivityRowContext,
): DashboardActivityRow {
  const tankLabel = ctx.tankNameMap.get(tx.source_funding_id) ?? null;
  const note = trimText(tx.description);
  const cat = trimText(ctx.categoryName.get(tx.category_id));
  const currency = tx.currency || "TWD";

  if (isPersonalInvestmentTransaction(tx)) {
    return {
      id: tx.id,
      date: tx.date,
      summary: note || cat || ctx.fallbackInvest,
      categoryLabel: cat || ctx.fallbackInvest,
      tankLabel,
      amount: tx.amount,
      currency,
      filterKind: "invest",
    };
  }

  return {
    id: tx.id,
    date: tx.date,
    summary: note || cat || ctx.fallbackUncategorized,
    categoryLabel: cat || ctx.fallbackUncategorized,
    tankLabel,
    amount: tx.amount,
    currency,
    filterKind: tx.amount < 0 ? "expense" : "income",
  };
}

function mergeRecentCashRow(
  tx: RecentCashDisplay,
  existing: DashboardActivityRow | undefined,
  ctx: ActivityRowContext,
): DashboardActivityRow {
  const note = trimText(tx.description);
  const cat =
    trimText(tx.category_name) ||
    trimText(ctx.categoryName.get(tx.category_id || ""));
  const tankLabel =
    trimText(tx.funding_name) ||
    ctx.tankNameMap.get(tx.source_funding_id || "") ||
    existing?.tankLabel ||
    null;

  return {
    id: tx.id,
    date: tx.date,
    summary: note || cat || ctx.fallbackUncategorized,
    categoryLabel: cat || existing?.categoryLabel || ctx.fallbackUncategorized,
    tankLabel,
    amount: tx.amount,
    currency: tx.currency || "TWD",
    filterKind: tx.amount < 0 ? "expense" : "income",
  };
}

function mergeRecentInvestRow(
  tx: DashboardInvestTxRow,
  existing: DashboardActivityRow | undefined,
  ctx: ActivityRowContext,
): DashboardActivityRow {
  const kindLabel = trimText(tx.kindLabel);
  const instrument = trimText(tx.instrumentLabel);
  const summaryParts = [kindLabel, instrument].filter(Boolean);
  const tankLabel =
    trimText(tx.funding_name) ||
    ctx.tankNameMap.get(tx.source_funding_id || "") ||
    existing?.tankLabel ||
    null;

  return {
    id: tx.id,
    date: tx.date,
    summary: summaryParts.join(" ") || existing?.summary || ctx.fallbackInvest,
    categoryLabel: kindLabel || existing?.categoryLabel || ctx.fallbackInvest,
    tankLabel,
    amount: tx.amount,
    currency: tx.currency || "TWD",
    filterKind: "invest",
  };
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

  const ctx: ActivityRowContext = {
    categoryName,
    tankNameMap,
    fallbackUncategorized:
      input.uncategorizedLabel ??
      i18n.t("fallback.uncategorized", {
        ns: "dashboard",
        defaultValue: "未分類",
      }),
    fallbackInvest:
      input.investLabel ??
      i18n.t("cash.investLabel", {
        ns: "dashboard",
        defaultValue: "投資",
      }),
  };

  const normalizedMonth = monthKey.replace(".", "-");
  const rows = new Map<string, DashboardActivityRow>();

  for (const tx of transactions) {
    if (tx.is_deleted === 1 || !tx.date.startsWith(normalizedMonth)) continue;
    rows.set(tx.id, buildStoreTxRow(tx, ctx));
  }

  for (const tx of recentCashTx) {
    if (!tx.date.startsWith(normalizedMonth)) continue;
    if ((tx.kind ?? "cash") !== "cash") continue;
    rows.set(tx.id, mergeRecentCashRow(tx, rows.get(tx.id), ctx));
  }

  for (const tx of recentInvestTx) {
    if (!tx.date.startsWith(normalizedMonth)) continue;
    rows.set(tx.id, mergeRecentInvestRow(tx, rows.get(tx.id), ctx));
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

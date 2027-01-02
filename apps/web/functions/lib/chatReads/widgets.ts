/** Deterministic read-only chat widgets built from verified chat read tool outputs. */

import type { PortfolioHoldingsDigest } from "#fn/chatReads/domains/portfolio";
import type { RetirementSummaryDigest } from "#fn/chatReads/domains/retirement";
import { roundMoney, roundOneDecimal } from "#fn/chatReads/domains/shared";
import type { McpFundingLocation } from "#fn/mcp/catalog";
import { sumAssetTanksTwd } from "#fn/mcp/netWorth";
import type { MonthStats } from "#fn/mcp/projections";

export const CHAT_READ_WIDGET_KINDS = [
  "month_cashflow_summary",
  "net_worth_snapshot",
  "portfolio_holdings_summary",
  "retirement_progress",
] as const;

export type ChatReadWidgetKind = (typeof CHAT_READ_WIDGET_KINDS)[number];

export const MAX_CHAT_READ_WIDGETS_PER_TURN = 2;

export interface MonthCashflowCategoryBar {
  name: string;
  amount_twd: number;
  share_pct: number;
}

export interface MonthCashflowSummaryWidget {
  kind: "month_cashflow_summary";
  month: string;
  income_twd: number;
  expense_twd: number;
  net_twd: number;
  top_categories: MonthCashflowCategoryBar[];
}

export interface NetWorthTankRow {
  name: string;
  bank_name: string | null;
  currency: string;
  balance_native: number;
  balance_twd: number;
}

export interface NetWorthSnapshotWidget {
  kind: "net_worth_snapshot";
  net_worth_twd: number;
  tanks_twd: number;
  investments_twd: number;
  top_tanks: NetWorthTankRow[];
  remaining_tank_count: number;
}

export interface PortfolioHoldingCardRow {
  symbol: string;
  name: string;
  asset_class: string;
  market_value_twd: number;
  unrealized_pnl_twd: number;
  return_pct: number;
}

export interface PortfolioHoldingsSummaryWidget {
  kind: "portfolio_holdings_summary";
  total_market_twd: number;
  total_cost_twd: number;
  total_unrealized_pnl_twd: number;
  total_return_pct: number;
  holding_count: number;
  holdings: PortfolioHoldingCardRow[];
  remaining_count: number;
}

export type RetirementProgressStatus =
  "unconfigured" | "empty" | "on_track" | "near" | "gap";

export interface RetirementProgressWidget {
  kind: "retirement_progress";
  configured: boolean;
  status: RetirementProgressStatus;
  current_age: number | null;
  target_retirement_age: number | null;
  liquid_pool_twd: number;
  fire_target_twd: number;
  progress_pct: number;
  surplus_or_gap_twd: number;
}

export type ChatReadWidget =
  | MonthCashflowSummaryWidget
  | NetWorthSnapshotWidget
  | PortfolioHoldingsSummaryWidget
  | RetirementProgressWidget;

function tankBalanceTwd(t: McpFundingLocation): number {
  return t.balance_twd != null ? t.balance_twd : t.balance_native || 0;
}

export function mergeChatReadWidgets(
  widgets: ReadonlyArray<ChatReadWidget>,
): ChatReadWidget[] {
  const order: ChatReadWidgetKind[] = [];
  const byKind = new Map<ChatReadWidgetKind, ChatReadWidget>();
  for (const w of widgets) {
    if (!CHAT_READ_WIDGET_KINDS.includes(w.kind)) continue;
    if (!byKind.has(w.kind)) order.push(w.kind);
    byKind.set(w.kind, w);
  }
  return order
    .map((k) => byKind.get(k))
    .filter((w): w is ChatReadWidget => w != null)
    .slice(0, MAX_CHAT_READ_WIDGETS_PER_TURN);
}

export function buildMonthCashflowWidget(
  stats: Omit<MonthStats, "_source">,
): MonthCashflowSummaryWidget {
  const expenseTotal = Math.max(0, stats.expense_twd);
  const negatives = (stats.by_category ?? [])
    .filter((c) => c.amount_twd < 0)
    .map((c) => ({
      name: (c.category_name || "未分類").trim() || "未分類",
      amount_twd: Math.abs(c.amount_twd),
    }))
    .sort((a, b) => b.amount_twd - a.amount_twd)
    .slice(0, 5);

  const top_categories = negatives.map((row) => {
    const share =
      expenseTotal > 0
        ? Math.min(100, Math.max(0, (row.amount_twd / expenseTotal) * 100))
        : 0;
    return {
      name: row.name,
      amount_twd: roundMoney(row.amount_twd),
      share_pct: roundOneDecimal(share),
    };
  });

  return {
    kind: "month_cashflow_summary",
    month: stats.month,
    income_twd: roundMoney(stats.income_twd),
    expense_twd: roundMoney(expenseTotal),
    net_twd: roundMoney(stats.net_twd),
    top_categories,
  };
}

export function buildNetWorthSnapshotWidget(
  tanks: ReadonlyArray<McpFundingLocation>,
  positionsMarketTwd: number,
): NetWorthSnapshotWidget {
  const assetTanks = tanks.filter(
    (t) => t.classification === "asset" && t.kind !== "credit_card",
  );
  const tanks_twd = roundMoney(sumAssetTanksTwd(tanks));
  const investments_twd = roundMoney(positionsMarketTwd);
  const net_worth_twd = roundMoney(tanks_twd + investments_twd);

  const sorted = [...assetTanks].sort(
    (a, b) => Math.abs(tankBalanceTwd(b)) - Math.abs(tankBalanceTwd(a)),
  );
  const top_tanks = sorted.slice(0, 6).map((t) => ({
    name: t.name,
    bank_name: t.bank_name,
    currency: t.currency || "TWD",
    balance_native: roundMoney(t.balance_native),
    balance_twd: roundMoney(tankBalanceTwd(t)),
  }));
  const remaining_tank_count = Math.max(
    0,
    assetTanks.length - top_tanks.length,
  );

  return {
    kind: "net_worth_snapshot",
    net_worth_twd,
    tanks_twd,
    investments_twd,
    top_tanks,
    remaining_tank_count,
  };
}

export function buildPortfolioHoldingsWidget(
  digest: PortfolioHoldingsDigest,
): PortfolioHoldingsSummaryWidget {
  const holdings = (digest.holdings ?? []).slice(0, 5).map((h) => ({
    symbol: h.symbol,
    name: h.name,
    asset_class: h.asset_class,
    market_value_twd: roundMoney(h.market_value_twd),
    unrealized_pnl_twd: roundMoney(h.unrealized_pnl_twd),
    return_pct: h.return_pct,
  }));
  const holding_count = Math.max(0, Math.floor(digest.holding_count));
  return {
    kind: "portfolio_holdings_summary",
    total_market_twd: roundMoney(digest.total_market_twd),
    total_cost_twd: roundMoney(digest.total_cost_twd),
    total_unrealized_pnl_twd: roundMoney(digest.total_unrealized_pnl_twd),
    total_return_pct: digest.total_return_pct,
    holding_count,
    holdings,
    remaining_count: Math.max(0, holding_count - holdings.length),
  };
}

export function deriveRetirementProgressStatus(
  summary: RetirementSummaryDigest,
): RetirementProgressStatus {
  if (!summary.configured) return "unconfigured";
  const liquid = summary.liquid_pool_twd;
  const current = summary.current_pool_twd;
  if (liquid <= 0 && current <= 0) return "empty";
  const pct = summary.fire_progress_pct;
  if (pct >= 100) return "on_track";
  if (pct >= 75) return "near";
  return "gap";
}

export function buildRetirementProgressWidget(
  summary: RetirementSummaryDigest,
): RetirementProgressWidget {
  if (!summary.configured) {
    return {
      kind: "retirement_progress",
      configured: false,
      status: "unconfigured",
      current_age: null,
      target_retirement_age: null,
      liquid_pool_twd: 0,
      fire_target_twd: 0,
      progress_pct: 0,
      surplus_or_gap_twd: 0,
    };
  }
  const status = deriveRetirementProgressStatus(summary);
  const liquid_pool_twd = roundMoney(summary.liquid_pool_twd);
  const fire_target_twd = roundMoney(summary.fire_target_twd);
  const progress_pct = summary.fire_progress_pct;
  const surplus_or_gap_twd = roundMoney(liquid_pool_twd - fire_target_twd);

  return {
    kind: "retirement_progress",
    configured: true,
    status,
    current_age: summary.current_age,
    target_retirement_age: summary.target_retirement_age,
    liquid_pool_twd,
    fire_target_twd,
    progress_pct,
    surplus_or_gap_twd,
  };
}

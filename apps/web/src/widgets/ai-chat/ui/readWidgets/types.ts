/** Frontend mirror of server `ChatReadWidget` payloads with runtime sanitization. */

export const CHAT_READ_WIDGET_KINDS = [
  "month_cashflow_summary",
  "net_worth_snapshot",
  "portfolio_holdings_summary",
  "retirement_progress",
] as const;

export type ChatReadWidgetKind = (typeof CHAT_READ_WIDGET_KINDS)[number];

export const MAX_CHAT_READ_WIDGETS_PER_TURN = 2;

export type MonthCashflowCategoryBar = {
  name: string;
  amount_twd: number;
  share_pct: number;
};

export type MonthCashflowSummaryWidget = {
  kind: "month_cashflow_summary";
  month: string;
  income_twd: number;
  expense_twd: number;
  net_twd: number;
  top_categories: MonthCashflowCategoryBar[];
};

export type NetWorthTankRow = {
  name: string;
  bank_name: string | null;
  currency: string;
  balance_native: number;
  balance_twd: number;
};

export type NetWorthSnapshotWidget = {
  kind: "net_worth_snapshot";
  net_worth_twd: number;
  tanks_twd: number;
  investments_twd: number;
  top_tanks: NetWorthTankRow[];
  remaining_tank_count: number;
};

export type PortfolioHoldingCardRow = {
  symbol: string;
  name: string;
  asset_class: string;
  market_value_twd: number;
  unrealized_pnl_twd: number;
  return_pct: number;
};

export type PortfolioHoldingsSummaryWidget = {
  kind: "portfolio_holdings_summary";
  total_market_twd: number;
  total_cost_twd: number;
  total_unrealized_pnl_twd: number;
  total_return_pct: number;
  holding_count: number;
  holdings: PortfolioHoldingCardRow[];
  remaining_count: number;
};

export type RetirementProgressStatus =
  "unconfigured" | "empty" | "on_track" | "near" | "gap";

export type RetirementProgressWidget = {
  kind: "retirement_progress";
  configured: boolean;
  status: RetirementProgressStatus;
  current_age: number | null;
  target_retirement_age: number | null;
  liquid_pool_twd: number;
  fire_target_twd: number;
  progress_pct: number;
  surplus_or_gap_twd: number;
};

export type ChatReadWidget =
  | MonthCashflowSummaryWidget
  | NetWorthSnapshotWidget
  | PortfolioHoldingsSummaryWidget
  | RetirementProgressWidget;

function finiteNum(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function nonEmptyString(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  return s ? s : null;
}

function isKind(v: unknown): v is ChatReadWidgetKind {
  return (
    typeof v === "string" &&
    (CHAT_READ_WIDGET_KINDS as readonly string[]).includes(v)
  );
}

function parseCategoryBar(raw: unknown): MonthCashflowCategoryBar | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const name = nonEmptyString(row.name);
  const amount_twd = finiteNum(row.amount_twd);
  const share_pct = finiteNum(row.share_pct);
  if (!name || amount_twd === null || share_pct === null) return null;
  if (amount_twd < 0 || share_pct < 0 || share_pct > 100) return null;
  return { name, amount_twd, share_pct };
}

function parseMonthCashflow(
  raw: Record<string, unknown>,
): ChatReadWidget | null {
  const month = nonEmptyString(raw.month);
  const income_twd = finiteNum(raw.income_twd);
  const expense_twd = finiteNum(raw.expense_twd);
  const net_twd = finiteNum(raw.net_twd);
  if (
    !month ||
    income_twd === null ||
    expense_twd === null ||
    net_twd === null
  ) {
    return null;
  }
  if (expense_twd < 0) return null;
  const top_categories: MonthCashflowCategoryBar[] = [];
  if (Array.isArray(raw.top_categories)) {
    for (const item of raw.top_categories) {
      const bar = parseCategoryBar(item);
      if (bar) top_categories.push(bar);
      if (top_categories.length >= 5) break;
    }
  }
  return {
    kind: "month_cashflow_summary",
    month,
    income_twd,
    expense_twd,
    net_twd,
    top_categories,
  };
}

function parseTankRow(raw: unknown): NetWorthTankRow | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const name = nonEmptyString(row.name);
  const currency = nonEmptyString(row.currency) ?? "TWD";
  const balance_native = finiteNum(row.balance_native);
  const balance_twd = finiteNum(row.balance_twd);
  if (!name || balance_native === null || balance_twd === null) return null;
  const bank_name =
    row.bank_name === null
      ? null
      : typeof row.bank_name === "string"
        ? row.bank_name.trim() || null
        : null;
  return { name, bank_name, currency, balance_native, balance_twd };
}

function parseNetWorth(raw: Record<string, unknown>): ChatReadWidget | null {
  const net_worth_twd = finiteNum(raw.net_worth_twd);
  const tanks_twd = finiteNum(raw.tanks_twd);
  const investments_twd = finiteNum(raw.investments_twd);
  const remaining_tank_count = finiteNum(raw.remaining_tank_count);
  if (
    net_worth_twd === null ||
    tanks_twd === null ||
    investments_twd === null ||
    remaining_tank_count === null ||
    remaining_tank_count < 0
  ) {
    return null;
  }
  const top_tanks: NetWorthTankRow[] = [];
  if (Array.isArray(raw.top_tanks)) {
    for (const item of raw.top_tanks) {
      const row = parseTankRow(item);
      if (row) top_tanks.push(row);
      if (top_tanks.length >= 6) break;
    }
  }
  return {
    kind: "net_worth_snapshot",
    net_worth_twd,
    tanks_twd,
    investments_twd,
    top_tanks,
    remaining_tank_count: Math.floor(remaining_tank_count),
  };
}

function parseHoldingRow(raw: unknown): PortfolioHoldingCardRow | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const symbol = nonEmptyString(row.symbol);
  const name = nonEmptyString(row.name);
  const asset_class = nonEmptyString(row.asset_class) ?? "stock";
  const market_value_twd = finiteNum(row.market_value_twd);
  const unrealized_pnl_twd = finiteNum(row.unrealized_pnl_twd);
  const return_pct = finiteNum(row.return_pct);
  if (
    !symbol ||
    !name ||
    market_value_twd === null ||
    unrealized_pnl_twd === null ||
    return_pct === null
  ) {
    return null;
  }
  return {
    symbol,
    name,
    asset_class,
    market_value_twd,
    unrealized_pnl_twd,
    return_pct,
  };
}

function parsePortfolio(raw: Record<string, unknown>): ChatReadWidget | null {
  const total_market_twd = finiteNum(raw.total_market_twd);
  const total_cost_twd = finiteNum(raw.total_cost_twd);
  const total_unrealized_pnl_twd = finiteNum(raw.total_unrealized_pnl_twd);
  const total_return_pct = finiteNum(raw.total_return_pct);
  const holding_count = finiteNum(raw.holding_count);
  const remaining_count = finiteNum(raw.remaining_count);
  if (
    total_market_twd === null ||
    total_cost_twd === null ||
    total_unrealized_pnl_twd === null ||
    total_return_pct === null ||
    holding_count === null ||
    remaining_count === null ||
    holding_count < 0 ||
    remaining_count < 0
  ) {
    return null;
  }
  const holdings: PortfolioHoldingCardRow[] = [];
  if (Array.isArray(raw.holdings)) {
    for (const item of raw.holdings) {
      const row = parseHoldingRow(item);
      if (row) holdings.push(row);
      if (holdings.length >= 5) break;
    }
  }
  return {
    kind: "portfolio_holdings_summary",
    total_market_twd,
    total_cost_twd,
    total_unrealized_pnl_twd,
    total_return_pct,
    holding_count: Math.floor(holding_count),
    holdings,
    remaining_count: Math.floor(remaining_count),
  };
}

const RETIREMENT_STATUSES = new Set<RetirementProgressStatus>([
  "unconfigured",
  "empty",
  "on_track",
  "near",
  "gap",
]);

function parseRetirement(raw: Record<string, unknown>): ChatReadWidget | null {
  if (raw.configured !== true && raw.configured !== false) return null;
  const configured = raw.configured === true;
  const statusRaw = raw.status;
  if (
    typeof statusRaw !== "string" ||
    !RETIREMENT_STATUSES.has(statusRaw as RetirementProgressStatus)
  ) {
    return null;
  }
  const status = statusRaw as RetirementProgressStatus;
  const liquid_pool_twd = finiteNum(raw.liquid_pool_twd);
  const fire_target_twd = finiteNum(raw.fire_target_twd);
  const progress_pct = finiteNum(raw.progress_pct);
  const surplus_or_gap_twd = finiteNum(raw.surplus_or_gap_twd);
  if (
    liquid_pool_twd === null ||
    fire_target_twd === null ||
    progress_pct === null ||
    surplus_or_gap_twd === null
  ) {
    return null;
  }
  const current_age =
    raw.current_age === null ? null : finiteNum(raw.current_age);
  const target_retirement_age =
    raw.target_retirement_age === null
      ? null
      : finiteNum(raw.target_retirement_age);
  if (raw.current_age !== null && current_age === null) return null;
  if (raw.target_retirement_age !== null && target_retirement_age === null) {
    return null;
  }
  return {
    kind: "retirement_progress",
    configured,
    status,
    current_age,
    target_retirement_age,
    liquid_pool_twd,
    fire_target_twd,
    progress_pct,
    surplus_or_gap_twd,
  };
}

function parseOneWidget(raw: unknown): ChatReadWidget | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const kind = row.kind;
  if (!isKind(kind)) return null;
  switch (kind) {
    case "month_cashflow_summary":
      return parseMonthCashflow(row);
    case "net_worth_snapshot":
      return parseNetWorth(row);
    case "portfolio_holdings_summary":
      return parsePortfolio(row);
    case "retirement_progress":
      return parseRetirement(row);
    default:
      return null;
  }
}

export function sanitizeChatReadWidgets(
  raw: unknown,
): ChatReadWidget[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const order: ChatReadWidgetKind[] = [];
  const byKind = new Map<ChatReadWidgetKind, ChatReadWidget>();
  for (const item of raw) {
    const widget = parseOneWidget(item);
    if (!widget) continue;
    if (!byKind.has(widget.kind)) order.push(widget.kind);
    byKind.set(widget.kind, widget);
  }
  const out = order
    .map((k) => byKind.get(k))
    .filter((w): w is ChatReadWidget => w != null)
    .slice(0, MAX_CHAT_READ_WIDGETS_PER_TURN);
  return out.length > 0 ? out : undefined;
}

export function widgetsFromContext(
  rawContext: string | undefined,
): ChatReadWidget[] | undefined {
  if (!rawContext) return undefined;
  try {
    const parsed: unknown = JSON.parse(rawContext);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return undefined;
    }
    const widgets = (parsed as { widgets?: unknown }).widgets;
    return sanitizeChatReadWidgets(widgets);
  } catch {
    return undefined;
  }
}

/**
 * Authoritative Capability catalog, OAuth scope mappings, and tool capability maps.
 * Single source of truth for MCP and conversational assistant ("聊聊").
 */

import {
  SCOPE_FINANCE_CATEGORIES_CREATE,
  SCOPE_FINANCE_LEDGER_EXPENSES_CREATE,
  SCOPE_FINANCE_LEDGERS_READ,
  SCOPE_FINANCE_PORTFOLIO_BOOKS_READ,
  SCOPE_FINANCE_READ,
  SCOPE_FINANCE_TX_CREATE,
} from "#fn/oauth/scopes";

export type Capability =
  | "personal.read"
  | "personal.tx.write"
  | "personal.tx.update"
  | "personal.categories.write"
  | "ledger.read"
  | "ledger.expense.write"
  | "portfolio.read"
  | "shared.write"
  | "shared.invite.manage"
  | "account.session"
  | "account.export"
  | "agent.grant.manage";

/**
 * External OAuth scope required for each delegable capability.
 * Capabilities omitted here (or mapped to undefined) are NEVER delegable to OAuth grants.
 */
export const CAPABILITY_TO_OAUTH_SCOPE: Partial<Record<Capability, string>> = {
  "personal.read": SCOPE_FINANCE_READ,
  "personal.tx.write": SCOPE_FINANCE_TX_CREATE,
  "personal.tx.update": SCOPE_FINANCE_TX_CREATE,
  "personal.categories.write": SCOPE_FINANCE_CATEGORIES_CREATE,
  "ledger.read": SCOPE_FINANCE_LEDGERS_READ,
  "ledger.expense.write": SCOPE_FINANCE_LEDGER_EXPENSES_CREATE,
  "portfolio.read": SCOPE_FINANCE_PORTFOLIO_BOOKS_READ,
};

/** All registered MCP tools mapped to their required internal capability. */
export const MCP_TOOL_CAPABILITIES: Record<string, Capability> = {
  // Personal read (16)
  get_personal_snapshot: "personal.read",
  list_funding_locations: "personal.read",
  list_categories: "personal.read",
  list_category_groups: "personal.read",
  list_transactions: "personal.read",
  get_personal_transaction: "personal.read",
  get_month_stats: "personal.read",
  get_year_cashflow: "personal.read",
  get_invest_year: "personal.read",
  list_spend_calendar: "personal.read",
  get_portfolio_holdings: "personal.read",
  get_dividend_year: "personal.read",
  get_net_worth_history: "personal.read",
  get_loans: "personal.read",
  get_retirement_summary: "personal.read",
  list_schedules: "personal.read",
  // Personal write (4)
  create_personal_transaction: "personal.tx.write",
  update_personal_transaction: "personal.tx.update",
  create_category_group: "personal.categories.write",
  create_category: "personal.categories.write",
  // Shared ledger read (5)
  list_shared_ledgers: "ledger.read",
  list_ledger_categories: "ledger.read",
  list_ledger_parties: "ledger.read",
  list_ledger_expenses: "ledger.read",
  get_ledger_settlement: "ledger.read",
  // Shared ledger write (1)
  create_ledger_expense: "ledger.expense.write",
  // Shared portfolio book read (3)
  list_portfolio_books: "portfolio.read",
  get_portfolio_book_holdings: "portfolio.read",
  list_portfolio_book_trades: "portfolio.read",
};

/** All 14 in-app conversational assistant ("聊聊") read tools mapped to capabilities. */
export const CHAT_READ_TOOL_CAPABILITIES: Record<string, Capability> = {
  // Personal read (7)
  get_month_stats: "personal.read",
  get_year_cashflow: "personal.read",
  get_invest_year: "personal.read",
  list_spend_calendar: "personal.read",
  get_balances: "personal.read",
  find_personal_transaction: "personal.read",
  list_chat_catalog: "personal.read",
  // Shared ledger read (2)
  get_ledger_settlement: "ledger.read",
  get_ledger_expenses: "ledger.read",
  // Portfolio / loans / retirement / net worth read (5)
  get_portfolio_holdings: "portfolio.read",
  get_dividend_year: "portfolio.read",
  get_loans: "portfolio.read",
  get_retirement_summary: "portfolio.read",
  get_net_worth_history: "portfolio.read",
};

export function oauthScopeForCapability(capability: Capability): string | null {
  return CAPABILITY_TO_OAUTH_SCOPE[capability] ?? null;
}

export function requiredCapabilityForMcpTool(
  toolName: string,
): Capability | null {
  return MCP_TOOL_CAPABILITIES[toolName] ?? null;
}

export function requiredScopeForMcpTool(toolName: string): string | null {
  const capability = requiredCapabilityForMcpTool(toolName);
  if (!capability) return null;
  return oauthScopeForCapability(capability);
}

export function requiredCapabilityForChatReadTool(
  toolName: string,
): Capability | null {
  return CHAT_READ_TOOL_CAPABILITIES[toolName] ?? null;
}

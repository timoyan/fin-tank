/** Shared types for colloquial chat drafts. Model never writes finance tables. */

export const CHAT_DRAFT_KINDS = [
  "personal_cash",
  "personal_transfer",
  "bank_bill_pay",
  "personal_invest_buy",
  "personal_invest_sell",
  "personal_dividend_cash",
  "personal_dividend_drip",
  "ledger_expense",
  "ledger_income",
  "portfolio_capital",
  "portfolio_invest_buy",
  "portfolio_invest_sell",
  "loan_payoff",
] as const;

export type ChatDraftKind = (typeof CHAT_DRAFT_KINDS)[number];

export const CHAT_DRAFT_STATUSES = [
  "pending",
  "confirmed",
  "cancelled",
  "expired",
] as const;

export type ChatDraftStatus = (typeof CHAT_DRAFT_STATUSES)[number];

export const DRAFT_TTL_MS = 30 * 60 * 1000;
export const DRAFT_PENDING_CAP = 20;
export const DRAFT_CLEANUP_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type DraftChoice = { id: string; name: string };

export type ChatDraftPayload = {
  fields: Record<string, unknown>;
  missing: string[];
  choices: Record<string, DraftChoice[]>;
};

export type ChatDraftRow = {
  id: string;
  user_id: string;
  kind: ChatDraftKind;
  payload: string;
  status: ChatDraftStatus;
  created_at: number;
  expires_at: number;
  confirmed_ref: string | null;
};

export type ChatDraftView = {
  id: string;
  kind: ChatDraftKind;
  status: ChatDraftStatus;
  expires_at: number;
  fields: Record<string, unknown>;
  missing: string[];
  choices: Record<string, DraftChoice[]>;
};

export type ConfirmedRef = {
  kind: string;
  id: string;
  view_path: string;
};

export function isChatDraftKind(value: unknown): value is ChatDraftKind {
  return (
    typeof value === "string" &&
    (CHAT_DRAFT_KINDS as readonly string[]).includes(value)
  );
}

export function isChatDraftStatus(value: unknown): value is ChatDraftStatus {
  return (
    typeof value === "string" &&
    (CHAT_DRAFT_STATUSES as readonly string[]).includes(value)
  );
}

/**
 * Read-only domain aggregators for the practice chat assistant (143-chat-ai-enhancements).
 * Strictly scoped by authenticated `userId`; uses `#fn/*` imports only (never `@/`).
 */
export {
  LOAN_STATUS_ERROR,
  type LoanDigestItem,
  type LoanStatusFilter,
  type LoansDigest,
  NET_WORTH_LIMIT_ERROR,
  type NetWorthHistoryDigest,
  parseLoanStatusFilter,
  parseNetWorthLimit,
  readLoans,
  readNetWorthHistory,
  resolveActiveLoanRatePct,
} from "./chatReads/domains/loansAndNetWorth";
export {
  type DividendYearDigest,
  type PortfolioHoldingDigestItem,
  type PortfolioHoldingsDigest,
  readDividendYear,
  readPortfolioHoldings,
} from "./chatReads/domains/portfolio";
export {
  type RetirementSummaryDigest,
  readRetirementSummary,
} from "./chatReads/domains/retirement";

/**
 * Sync scope: personal vs shared ledgers vs full.
 * Used by client cadence and `/api/sync?scope=`.
 */

import type {
  Ledger,
  LedgerMember,
  PortfolioBook,
  PortfolioMember,
} from "@/shared/model/finance/types";
import { isLedgerStatusClosed } from "@/shared/model/finance/types";

export type SyncScope = "all" | "personal" | "ledgers";

/**
 * POST `/api/sync` personal `changes.*` keys.
 * Mirror of `#fn/syncScope` PERSONAL_CHANGE_KEYS — SPA bundle must not import
 * Functions lib; `syncScope.parity.test.ts` freezes both lists.
 */
export const PERSONAL_CHANGE_KEYS = [
  "banks",
  "fundingLocations",
  "tankTypes",
  "groups",
  "categories",
  "transactions",
  "schedules",
  "instruments",
  "positions",
  "loans",
  "loanRatePeriods",
  "ledgerCategoryTemplates",
  "bankBillPayments",
  "retirementPlans",
  "retirementExternalAssets",
  "retirementCashflowEvents",
] as const;

/**
 * Shared ledger／portfolio `changes.*` keys.
 * Mirror of `#fn/syncScope` LEDGER_CHANGE_KEYS. Members／participants／invites
 * are server-authoritative and intentionally omitted.
 */
export const LEDGER_CHANGE_KEYS = [
  "ledgers",
  "ledgerCategories",
  "ledgerExpenses",
  "portfolioBooks",
  "portfolioCapitalEvents",
  "portfolioInstruments",
  "portfolioPositions",
  "portfolioTrades",
] as const;

export function parseSyncScope(raw: string | null | undefined): SyncScope {
  if (raw === "personal" || raw === "ledgers" || raw === "all") return raw;
  return "all";
}

/** ≥1 open multi-member ledger → near-realtime shared poll is useful. */
export function needsSharedLedgerPoll(
  ledgers: Ledger[] | undefined,
  ledgerMembers: LedgerMember[] | undefined,
): boolean {
  const closedOrDeleted = new Set(
    (ledgers || [])
      .filter((l) => l.is_deleted === 1 || isLedgerStatusClosed(l.status))
      .map((l) => l.id),
  );
  const byId = new Map<string, Set<string>>();
  for (const m of ledgerMembers || []) {
    if (closedOrDeleted.has(m.ledger_id)) continue;
    let set = byId.get(m.ledger_id);
    if (!set) {
      set = new Set();
      byId.set(m.ledger_id, set);
    }
    set.add(m.user_id);
    if (set.size >= 2) return true;
  }
  if (!ledgerMembers?.length) {
    for (const l of ledgers || []) {
      if (l.is_deleted !== 1 && !isLedgerStatusClosed(l.status)) return true;
    }
  }
  return false;
}

/** ≥1 open multi-member portfolio book → ledgers poll (capital 明細／月統計) is useful. */
export function needsSharedPortfolioPoll(
  books: PortfolioBook[] | undefined,
  members: PortfolioMember[] | undefined,
): boolean {
  const closedOrDeleted = new Set(
    (books || [])
      .filter((b) => b.is_deleted === 1 || isLedgerStatusClosed(b.status))
      .map((b) => b.id),
  );
  const byId = new Map<string, Set<string>>();
  for (const m of members || []) {
    if (closedOrDeleted.has(m.book_id)) continue;
    let set = byId.get(m.book_id);
    if (!set) {
      set = new Set();
      byId.set(m.book_id, set);
    }
    set.add(m.user_id);
    if (set.size >= 2) return true;
  }
  if (!members?.length) {
    for (const b of books || []) {
      if (b.is_deleted !== 1 && !isLedgerStatusClosed(b.status)) return true;
    }
  }
  return false;
}

/** Any open multi-member ledger or portfolio book → run shared `ledgers` poll. */
export function needsAnySharedPoll(
  ledgers: Ledger[] | undefined,
  ledgerMembers: LedgerMember[] | undefined,
  books: PortfolioBook[] | undefined,
  portfolioMembers: PortfolioMember[] | undefined,
): boolean {
  return (
    needsSharedLedgerPoll(ledgers, ledgerMembers) ||
    needsSharedPortfolioPoll(books, portfolioMembers)
  );
}

export function includesPersonalScope(scope: SyncScope): boolean {
  return scope === "all" || scope === "personal";
}

export function includesLedgersScope(scope: SyncScope): boolean {
  return scope === "all" || scope === "ledgers";
}

/**
 * When ledger／portfolio WS is healthy, stretch poll interval (legacy stretch).
 * Callers that disable poll entirely while WS is connected (111) never invoke
 * this path for timed sync; keep for interval queries／fallback callers.
 */
export function sharedPollIntervalMs(opts: {
  wsConnected: boolean;
  needsLedgerPoll: boolean;
  needsPortfolioPoll: boolean;
  fastMs?: number;
  slowMs?: number;
}): number {
  const fast = opts.fastMs ?? 20_000;
  const slow = opts.slowMs ?? 120_000;
  if (!opts.needsLedgerPoll && !opts.needsPortfolioPoll) return fast;
  if (opts.wsConnected) return slow;
  return fast;
}

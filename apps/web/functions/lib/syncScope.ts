export type SyncScope = "all" | "personal" | "ledgers";

/**
 * POST `/api/sync` `changes.*` keys for personal scope.
 * Keep mirrored in `@/shared/sync/syncScope` (SPA cannot import `#fn/*`);
 * parity test freezes both lists.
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
 * Shared ledger／portfolio book change keys.
 * Members／participants／invites are server-authoritative (dedicated APIs) —
 * intentionally omitted; push ignores them even if present.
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

export function includesPersonalScope(scope: SyncScope): boolean {
  return scope === "all" || scope === "personal";
}

export function includesLedgersScope(scope: SyncScope): boolean {
  return scope === "all" || scope === "ledgers";
}

/** Drop out-of-scope change keys so existing POST loops stay unchanged. */
export function filterChangesByScope(
  changes: Record<string, unknown>,
  scope: SyncScope,
): Record<string, unknown> {
  if (scope === "all") return changes;
  const next = { ...changes };
  if (scope === "personal") {
    for (const k of LEDGER_CHANGE_KEYS) delete next[k];
  } else if (scope === "ledgers") {
    for (const k of PERSONAL_CHANGE_KEYS) delete next[k];
  }
  return next;
}

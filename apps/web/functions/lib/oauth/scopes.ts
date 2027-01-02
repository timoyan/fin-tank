/** OAuth scope vocabulary for fin-tank MCP */

export const SCOPE_FINANCE_READ = "finance:read";
export const SCOPE_FINANCE_TX_CREATE = "finance:transactions:create";
export const SCOPE_FINANCE_CATEGORIES_CREATE = "finance:categories:create";
/** Shared ledgers the member belongs to. Not implied by finance:read. */
export const SCOPE_FINANCE_LEDGERS_READ = "finance:ledgers:read";
/** One new shared-ledger expense or income. Not implied by finance:transactions:create. */
export const SCOPE_FINANCE_LEDGER_EXPENSES_CREATE =
  "finance:ledger-expenses:create";
/** Shared portfolio books the member belongs to. Not implied by finance:read. */
export const SCOPE_FINANCE_PORTFOLIO_BOOKS_READ =
  "finance:portfolio-books:read";

export const ALL_SCOPES = [
  SCOPE_FINANCE_READ,
  SCOPE_FINANCE_TX_CREATE,
  SCOPE_FINANCE_CATEGORIES_CREATE,
  SCOPE_FINANCE_LEDGERS_READ,
  SCOPE_FINANCE_LEDGER_EXPENSES_CREATE,
  SCOPE_FINANCE_PORTFOLIO_BOOKS_READ,
] as const;

export type FinTankScope = (typeof ALL_SCOPES)[number];

const KNOWN = new Set<string>(ALL_SCOPES);

/** Parse space-delimited scope string; drop unknowns. */
export function parseScopes(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.trim().split(/\s+/)) {
    if (!KNOWN.has(part) || seen.has(part)) continue;
    seen.add(part);
    out.push(part);
  }
  return out;
}

export function formatScopes(scopes: readonly string[]): string {
  return [...scopes].join(" ");
}

/** Intersection of requested ∩ allowed (order preserved from requested). */
export function intersectScopes(
  requested: readonly string[],
  allowed: readonly string[],
): string[] {
  const allow = new Set(allowed);
  return requested.filter((s) => allow.has(s) && KNOWN.has(s));
}

export function hasScope(
  granted: readonly string[],
  required: string,
): boolean {
  return granted.includes(required);
}

export function scopesSupported(): string[] {
  return [...ALL_SCOPES];
}

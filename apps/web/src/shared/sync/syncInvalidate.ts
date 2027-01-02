import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryKeys";

/**
 * SyncInvalidateDomain — keep in sync with `#fn/syncInvalidate` / contracts.
 * Duplicated as a string union so the SPA bundle does not import Functions lib.
 */
export type SyncInvalidateDomain =
  | "funding"
  | "categories"
  | "transactions"
  | "stats"
  | "instruments"
  | "schedules"
  | "loans"
  | "billPayments"
  | "retirement"
  | "ledgers"
  | "portfolio";

const KNOWN = new Set<string>([
  "funding",
  "categories",
  "transactions",
  "stats",
  "instruments",
  "schedules",
  "loans",
  "billPayments",
  "retirement",
  "ledgers",
  "portfolio",
]);

export function parseSyncInvalidateList(raw: unknown): SyncInvalidateDomain[] {
  if (!Array.isArray(raw)) return [];
  const out: SyncInvalidateDomain[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "string" || !KNOWN.has(item) || seen.has(item)) {
      continue;
    }
    seen.add(item);
    out.push(item as SyncInvalidateDomain);
  }
  return out;
}

/** Parse optional sync GET `versions` map; drop unknown keys. */
export function parseSyncDomainVersions(
  raw: unknown,
): Partial<Record<SyncInvalidateDomain, number>> {
  let obj: unknown = raw;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
  const out: Partial<Record<SyncInvalidateDomain, number>> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (!KNOWN.has(k)) continue;
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isFinite(n) || n < 0) continue;
    out[k as SyncInvalidateDomain] = n;
  }
  return out;
}

/** Finest existing query-key prefixes per domain (contract table). */
export function mapSyncInvalidateToQueryKeys(
  domains: SyncInvalidateDomain[],
): readonly (readonly unknown[])[] {
  const keys: (readonly unknown[])[] = [];
  for (const d of domains) {
    switch (d) {
      case "funding":
        keys.push(
          queryKeys.personal.catalog.banks,
          queryKeys.personal.catalog.funding,
          queryKeys.personal.catalog.tankTypes,
        );
        break;
      case "categories":
        keys.push(
          queryKeys.personal.catalog.categories,
          queryKeys.personal.catalog.ledgerCategoryTemplates,
        );
        break;
      case "transactions":
        keys.push(queryKeys.personal.transactions.all);
        break;
      case "stats":
        keys.push(queryKeys.personal.stats.all);
        break;
      case "instruments":
        keys.push(
          queryKeys.personal.catalog.instruments,
          queryKeys.personal.catalog.positions,
        );
        break;
      case "schedules":
        keys.push(queryKeys.personal.catalog.schedules);
        break;
      case "loans":
        keys.push(queryKeys.personal.catalog.loans);
        break;
      case "billPayments":
        keys.push(queryKeys.personal.catalog.bankBillPayments);
        break;
      case "retirement":
        keys.push(queryKeys.personal.catalog.retirement);
        break;
      case "ledgers":
        keys.push(queryKeys.shared.ledgers.all);
        break;
      case "portfolio":
        keys.push(queryKeys.shared.portfolio.all);
        break;
      default:
        break;
    }
  }
  return keys;
}

export function applySyncInvalidate(
  queryClient: QueryClient,
  domains: SyncInvalidateDomain[],
): void {
  for (const key of mapSyncInvalidateToQueryKeys(domains)) {
    void queryClient.invalidateQueries({ queryKey: key as unknown[] });
  }
}

/**
 * Map successful push outbound entity keys → invalidate domains.
 *
 * Pull probes run *before* push, so a quiet `invalidate: []` would miss the
 * rows just written. After watermark advances past outbound `updated_at`, the
 * next pull also will not see them — settle must invalidate from outbound.
 */
export function domainsFromOutboundChanges(
  changes: Record<string, readonly unknown[]>,
): SyncInvalidateDomain[] {
  const out: SyncInvalidateDomain[] = [];
  const add = (d: SyncInvalidateDomain) => {
    if (!out.includes(d)) out.push(d);
  };
  const has = (key: string) => (changes[key]?.length ?? 0) > 0;

  if (has("banks") || has("fundingLocations") || has("tankTypes")) {
    add("funding");
    // Account create／balance edits change GET /api/stats/net-worth tanks.
    add("stats");
  }
  if (has("groups") || has("categories") || has("ledgerCategoryTemplates")) {
    add("categories");
  }
  if (has("transactions")) {
    // Cash／transfer also move funding balances; stats (net-worth／year／recent)
    // are derived from transactions.
    add("transactions");
    add("stats");
    add("funding");
  }
  if (has("instruments") || has("positions")) {
    add("instruments");
    add("stats");
  }
  if (has("schedules")) add("schedules");
  if (has("loans") || has("loanRatePeriods")) add("loans");
  if (has("bankBillPayments")) {
    add("billPayments");
    add("funding");
  }
  if (
    has("retirementPlans") ||
    has("retirementExternalAssets") ||
    has("retirementCashflowEvents")
  ) {
    add("retirement");
  }
  if (has("ledgers") || has("ledgerCategories") || has("ledgerExpenses")) {
    add("ledgers");
  }
  if (
    has("portfolioBooks") ||
    has("portfolioCapitalEvents") ||
    has("portfolioInstruments") ||
    has("portfolioPositions") ||
    has("portfolioTrades")
  ) {
    add("portfolio");
  }
  return out;
}

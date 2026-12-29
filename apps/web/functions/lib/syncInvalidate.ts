/**
 * Sync pull invalidate domains (P4). Shared vocabulary for server emission
 * and documentation; client maps these onto queryKeys.
 */

export const SYNC_INVALIDATE_DOMAINS = [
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
] as const;

export type SyncInvalidateDomain = (typeof SYNC_INVALIDATE_DOMAINS)[number];

export type SyncInvalidateScope = "personal" | "ledgers" | "all";

export type SyncDomainVersions = Partial<Record<SyncInvalidateDomain, number>>;

const PERSONAL_DOMAINS: SyncInvalidateDomain[] = [
  "funding",
  "categories",
  "transactions",
  "stats",
  "instruments",
  "schedules",
  "loans",
  "billPayments",
  "retirement",
];

const LEDGERS_DOMAINS: SyncInvalidateDomain[] = ["ledgers", "portfolio"];

export function domainsForScope(
  scope: SyncInvalidateScope,
): SyncInvalidateDomain[] {
  if (scope === "personal") return [...PERSONAL_DOMAINS];
  if (scope === "ledgers") return [...LEDGERS_DOMAINS];
  return [...PERSONAL_DOMAINS, ...LEDGERS_DOMAINS];
}

/** Probe row: high-water vs `since` (null = not dirty). */
export type SyncInvalidateProbe = {
  domain: SyncInvalidateDomain;
  maxUpdatedAt: number | null;
};

/**
 * Pure: build invalidate list + versions map from scope／since／probes／optional
 * client watermarks (114).
 * `since === 0` → full scope invalidate; versions default to `healTimestamp`.
 * Incremental: include domain when maxUpdatedAt != null and (no client version
 * or server high-water > client).
 */
export function computeSyncInvalidate(opts: {
  scope: SyncInvalidateScope;
  since: number;
  probes: SyncInvalidateProbe[];
  clientVersions?: SyncDomainVersions;
  /** Used to fill versions on heal (`since === 0`). */
  healTimestamp?: number;
}): { invalidate: SyncInvalidateDomain[]; versions: SyncDomainVersions } {
  const allowed = new Set(domainsForScope(opts.scope));
  const client = opts.clientVersions ?? {};

  if (opts.since === 0) {
    const invalidate = domainsForScope(opts.scope);
    const ts = Math.max(0, Number(opts.healTimestamp) || 0);
    const versions: SyncDomainVersions = {};
    for (const d of invalidate) versions[d] = ts;
    return { invalidate, versions };
  }

  const highWater: SyncDomainVersions = {};
  for (const p of opts.probes) {
    if (!allowed.has(p.domain)) continue;
    if (p.maxUpdatedAt == null || !Number.isFinite(p.maxUpdatedAt)) continue;
    const prev = highWater[p.domain];
    if (prev == null || p.maxUpdatedAt > prev) {
      highWater[p.domain] = p.maxUpdatedAt;
    }
  }

  const invalidate: SyncInvalidateDomain[] = [];
  const versions: SyncDomainVersions = {};
  for (const d of Object.keys(highWater) as SyncInvalidateDomain[]) {
    const serverV = highWater[d];
    if (serverV == null) continue;
    const clientV = client[d];
    if (clientV != null && Number.isFinite(clientV) && serverV <= clientV) {
      continue;
    }
    invalidate.push(d);
    versions[d] = serverV;
  }
  return { invalidate, versions };
}

export function isSyncInvalidateDomain(
  value: unknown,
): value is SyncInvalidateDomain {
  return (
    typeof value === "string" &&
    (SYNC_INVALIDATE_DOMAINS as readonly string[]).includes(value)
  );
}

export function isPersonalSyncInvalidateDomain(
  value: unknown,
): value is SyncInvalidateDomain {
  return (
    typeof value === "string" &&
    (PERSONAL_DOMAINS as readonly string[]).includes(value)
  );
}

/** Parse optional client `versions` JSON (query param). Ignores bad keys. */
export function parseSyncDomainVersions(raw: unknown): SyncDomainVersions {
  let obj: unknown = raw;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
  const out: SyncDomainVersions = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (!isSyncInvalidateDomain(k)) continue;
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isFinite(n) || n < 0) continue;
    out[k] = n;
  }
  return out;
}

/**
 * Map successful push outbound entity keys → invalidate domains.
 * Keep in sync with SPA `domainsFromOutboundChanges`.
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
    add("stats");
  }
  if (has("groups") || has("categories") || has("ledgerCategoryTemplates")) {
    add("categories");
  }
  if (has("transactions")) {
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
  if (has("ledgers") || has("ledgerCategories") || has("ledgerExpenses")) {
    add("ledgers");
  }
  if (has("portfolioBooks") || has("portfolioCapitalEvents")) {
    add("portfolio");
  }
  if (
    has("retirementPlans") ||
    has("retirementExternalAssets") ||
    has("retirementCashflowEvents")
  ) {
    add("retirement");
  }
  return out;
}

/** Personal-only domains from outbound (for personal_dirty WS). */
export function personalDomainsFromOutboundChanges(
  changes: Record<string, readonly unknown[]>,
): SyncInvalidateDomain[] {
  return domainsFromOutboundChanges(changes).filter((d) =>
    (PERSONAL_DOMAINS as readonly string[]).includes(d),
  );
}

import { useMemo } from "react";
import { queryKeys } from "@/shared/api/queryKeys";
import { mergeLwwRows } from "@/shared/lib/mergeLwwRows";
import { useMergedReadQuery } from "@/shared/lib/useMergedReadQuery";
import { usePersonalGetQuery } from "@/shared/lib/usePersonalGetQuery";
import {
  normalizeBank,
  normalizeFundingKind,
  normalizeFundingLocation,
} from "@/shared/model/finance/fundingKinds";
import { normalizeTankTypeDef } from "@/shared/model/finance/tankTypes";
import type {
  Bank,
  CategoryGroup,
  CategoryItem,
  FundingLocation,
  LedgerCategoryTemplate,
  TankTypeDefinition,
} from "@/shared/model/finance/types";

export type CategoryCatalog = {
  groups: CategoryGroup[];
  categories: CategoryItem[];
};

/** Module-level defaults keep the pre-fetch value identity-stable. */
const EMPTY_BANKS: Bank[] = [];
const EMPTY_FUNDING: FundingLocation[] = [];
const EMPTY_TANK_TYPES: TankTypeDefinition[] = [];
const EMPTY_CATEGORY_CATALOG: CategoryCatalog = {
  groups: [],
  categories: [],
};
const EMPTY_LEDGER_CATEGORY_TEMPLATES: LedgerCategoryTemplate[] = [];

type RawRow = Record<string, unknown>;

function rowId(raw: RawRow): string {
  return String(raw.id ?? "");
}

function updatedAt(raw: RawRow): number {
  return Number(raw.updated_at) || 0;
}

function deletedFlag(raw: RawRow): number {
  return raw.is_deleted === 1 ? 1 : 0;
}

/**
 * The shared normalizers substitute `Date.now()` for a falsy `updated_at`,
 * which would make a stale server row win the overlay. The server column is
 * NOT NULL, so restore the value it actually sent.
 */
function withServerTimestamp<T extends { updated_at: number }>(
  normalized: T,
  raw: RawRow,
): T {
  return { ...normalized, updated_at: updatedAt(raw) };
}

function banksFromApi(data: { banks?: RawRow[] }): Bank[] {
  return (data.banks || []).map((raw) =>
    withServerTimestamp(
      normalizeBank({
        id: rowId(raw),
        name: String(raw.name ?? ""),
        typical_statement_day:
          raw.typical_statement_day == null
            ? null
            : Number(raw.typical_statement_day),
        updated_at: updatedAt(raw),
        is_deleted: deletedFlag(raw),
      }),
      raw,
    ),
  );
}

function fundingFromApi(data: {
  fundingLocations?: RawRow[];
}): FundingLocation[] {
  return (data.fundingLocations || []).map((raw) =>
    withServerTimestamp(
      normalizeFundingLocation({
        id: rowId(raw),
        name: String(raw.name ?? ""),
        kind: normalizeFundingKind(raw.kind),
        bank_id: raw.bank_id == null ? null : String(raw.bank_id),
        currency: raw.currency == null ? "TWD" : String(raw.currency),
        balance: Number(raw.balance) || 0,
        card_last4: raw.card_last4 == null ? null : String(raw.card_last4),
        can_pay: raw.can_pay ? 1 : 0,
        updated_at: updatedAt(raw),
        is_deleted: deletedFlag(raw),
      }),
      raw,
    ),
  );
}

function categoryCatalogFromApi(data: {
  groups?: RawRow[];
  categories?: RawRow[];
}): CategoryCatalog {
  return {
    groups: (data.groups || []).map((raw) => ({
      id: rowId(raw),
      name: String(raw.name ?? ""),
      updated_at: updatedAt(raw),
      is_deleted: deletedFlag(raw),
    })),
    categories: (data.categories || []).map((raw) => ({
      id: rowId(raw),
      group_id: String(raw.group_id ?? ""),
      name: String(raw.name ?? ""),
      type: raw.type === "income" ? "income" : "expense",
      updated_at: updatedAt(raw),
      is_deleted: deletedFlag(raw),
    })),
  };
}

function tankTypesFromApi(data: {
  tankTypes?: RawRow[];
}): TankTypeDefinition[] {
  return (data.tankTypes || []).map((raw) =>
    withServerTimestamp(
      normalizeTankTypeDef({
        id: rowId(raw),
        name: String(raw.name ?? ""),
        classification:
          raw.classification === "liability" ? "liability" : "asset",
        can_payoff: raw.can_payoff ? 1 : 0,
        can_use_for_investment: raw.can_use_for_investment ? 1 : 0,
        updated_at: updatedAt(raw),
        is_deleted: deletedFlag(raw),
      }),
      raw,
    ),
  );
}

/** Mirror server `templateNamesFromRow` — GET may send `names` or `names_json`. */
function templateNamesFromRaw(raw: RawRow): string[] {
  if (Array.isArray(raw.names)) {
    return raw.names.map((n) => String(n ?? "")).filter((n) => n.trim());
  }
  if (typeof raw.names_json === "string" && raw.names_json) {
    try {
      const parsed = JSON.parse(raw.names_json);
      if (Array.isArray(parsed)) {
        return parsed.map((n) => String(n ?? "")).filter((n) => n.trim());
      }
    } catch {
      return [];
    }
  }
  return [];
}

function ledgerCategoryTemplatesFromApi(data: {
  ledgerCategoryTemplates?: RawRow[];
}): LedgerCategoryTemplate[] {
  return (data.ledgerCategoryTemplates || []).map((raw) => ({
    id: rowId(raw),
    name: String(raw.name ?? ""),
    names: templateNamesFromRaw(raw),
    updated_at: updatedAt(raw),
    is_deleted: deletedFlag(raw),
  }));
}

/** GET /api/banks. `enabled` false while logged out so no request is issued. */
export function useBanksQuery(enabled = true) {
  return usePersonalGetQuery(
    queryKeys.personal.catalog.banks,
    "banks",
    banksFromApi,
    "無法載入銀行資料",
    EMPTY_BANKS,
    enabled,
  );
}

/** GET /api/funding — materialized native balances, tombstones included. */
export function useFundingLocationsQuery(enabled = true) {
  return usePersonalGetQuery(
    queryKeys.personal.catalog.funding,
    "funding",
    fundingFromApi,
    "無法載入資金位置",
    EMPTY_FUNDING,
    enabled,
  );
}

/** GET /api/categories — groups and categories arrive in one payload. */
export function useCategoryCatalogQuery(enabled = true) {
  return usePersonalGetQuery(
    queryKeys.personal.catalog.categories,
    "categories",
    categoryCatalogFromApi,
    "無法載入分類",
    EMPTY_CATEGORY_CATALOG,
    enabled,
  );
}

/** GET /api/tank-types — persisted rows only; defaults merge at the call site. */
export function useTankTypesQuery(enabled = true) {
  return usePersonalGetQuery(
    queryKeys.personal.catalog.tankTypes,
    "tank-types",
    tankTypesFromApi,
    "無法載入水箱類型",
    EMPTY_TANK_TYPES,
    enabled,
  );
}

/** GET /api/ledger-category-templates — includes soft-deleted tombstones. */
export function useLedgerCategoryTemplatesQuery(enabled = true) {
  return usePersonalGetQuery(
    queryKeys.personal.catalog.ledgerCategoryTemplates,
    "ledger-category-templates",
    ledgerCategoryTemplatesFromApi,
    "無法載入帳本科目範本",
    EMPTY_LEDGER_CATEGORY_TEMPLATES,
    enabled,
  );
}

type CatalogQueryResult<T> = {
  value: T;
  loading: boolean;
  error: string | null;
};

/** Query + LWW overlay for banks. Pass `enabled` from the session gate. */
export function useMergedBanks(
  store: readonly Bank[],
  enabled = true,
): CatalogQueryResult<Bank[]> {
  return useMergedReadQuery(useBanksQuery, store, enabled);
}

/** Query + LWW overlay for funding locations. */
export function useMergedFundingLocations(
  store: readonly FundingLocation[],
  enabled = true,
): CatalogQueryResult<FundingLocation[]> {
  return useMergedReadQuery(useFundingLocationsQuery, store, enabled);
}

/** Query + LWW overlay for category groups and categories. */
export function useMergedCategoryCatalog(
  storeGroups: readonly CategoryGroup[],
  storeCategories: readonly CategoryItem[],
  enabled = true,
): CatalogQueryResult<CategoryCatalog> {
  const query = useCategoryCatalogQuery(enabled);
  const value = useMemo(
    () => ({
      groups: mergeLwwRows(query.value.groups, storeGroups),
      categories: mergeLwwRows(query.value.categories, storeCategories),
    }),
    [query.value.groups, query.value.categories, storeGroups, storeCategories],
  );
  return { value, loading: query.loading, error: query.error };
}

/**
 * Query + LWW overlay for persisted tank types.
 * Callers that need system defaults still run `mergeTankTypesWithDefaults`.
 */
export function useMergedTankTypes(
  store: readonly TankTypeDefinition[],
  enabled = true,
): CatalogQueryResult<TankTypeDefinition[]> {
  return useMergedReadQuery(useTankTypesQuery, store, enabled);
}

/** Query + LWW overlay for ledger category templates. */
export function useMergedLedgerCategoryTemplates(
  store: readonly LedgerCategoryTemplate[],
  enabled = true,
): CatalogQueryResult<LedgerCategoryTemplate[]> {
  return useMergedReadQuery(useLedgerCategoryTemplatesQuery, store, enabled);
}

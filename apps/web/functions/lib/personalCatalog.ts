/**
 * Personal catalog read helpers (100).
 *
 * Rows are field-for-field what the `/api/sync` personal pull emits for the
 * same table, so the arrays are drop-in for the client store arrays. Soft
 * deleted rows are returned with `is_deleted: 1`; callers filter.
 *
 * Distinct from `#fn/mcp/catalog`, which denormalizes for the MCP tool
 * contract (`McpFundingLocation` / `McpCategory`) and must not change.
 */

export type CatalogFundingKind =
  "bank_account" | "credit_card" | "cash" | "other";

export type CatalogBank = {
  id: string;
  name: string;
  typical_statement_day: number | null;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type CatalogFundingLocation = {
  id: string;
  name: string;
  kind: CatalogFundingKind;
  bank_id: string | null;
  currency: string;
  balance: number;
  card_last4: string | null;
  can_pay: 0 | 1;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type CatalogGroup = {
  id: string;
  name: string;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type CatalogCategory = {
  id: string;
  group_id: string;
  name: string;
  type: "income" | "expense";
  updated_at: number;
  is_deleted: 0 | 1;
};

export type CatalogTankType = {
  id: string;
  name: string;
  classification: "asset" | "liability";
  can_payoff: 0 | 1;
  can_use_for_investment: 0 | 1;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type CatalogLedgerCategoryTemplate = {
  id: string;
  name: string;
  names: string[];
  updated_at: number;
  is_deleted: 0 | 1;
};

export type CatalogCategoryPayload = {
  groups: CatalogGroup[];
  categories: CatalogCategory[];
};

type Row = Record<string, unknown>;

function text(value: unknown): string {
  return value == null ? "" : String(value);
}

function nullableText(value: unknown): string | null {
  if (value == null) return null;
  const s = String(value);
  return s === "" ? null : s;
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function flag(value: unknown): 0 | 1 {
  return value ? 1 : 0;
}

function statementDay(value: unknown): number | null {
  if (value == null) return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.trunc(n);
}

export function toCatalogBank(row: Row): CatalogBank {
  return {
    id: text(row.id),
    name: text(row.name),
    typical_statement_day: statementDay(row.typical_statement_day),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

export function toCatalogFundingKind(value: unknown): CatalogFundingKind {
  if (
    value === "bank_account" ||
    value === "credit_card" ||
    value === "cash" ||
    value === "other"
  ) {
    return value;
  }
  return "other";
}

export function toCatalogFundingLocation(row: Row): CatalogFundingLocation {
  return {
    id: text(row.id),
    name: text(row.name),
    kind: toCatalogFundingKind(row.kind),
    bank_id: nullableText(row.bank_id),
    currency: text(row.currency) || "TWD",
    balance: num(row.balance),
    card_last4: nullableText(row.card_last4),
    can_pay: flag(row.can_pay),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

export function toCatalogGroup(row: Row): CatalogGroup {
  return {
    id: text(row.id),
    name: text(row.name),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

export function toCatalogCategory(row: Row): CatalogCategory {
  return {
    id: text(row.id),
    group_id: text(row.group_id),
    name: text(row.name),
    type: row.type === "income" ? "income" : "expense",
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

export function toCatalogTankType(row: Row): CatalogTankType {
  return {
    id: text(row.id),
    name: text(row.name) || text(row.id),
    classification: row.classification === "liability" ? "liability" : "asset",
    can_payoff: flag(row.can_payoff),
    can_use_for_investment: flag(row.can_use_for_investment),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

/** Same parse rules as the former sync pull mapper for `names_json`. */
export function templateNamesFromRow(row: Row): string[] {
  if (typeof row.names_json === "string" && row.names_json) {
    try {
      const parsed = JSON.parse(row.names_json);
      if (Array.isArray(parsed)) {
        return parsed.map((n: unknown) => String(n ?? ""));
      }
    } catch {
      return [];
    }
  } else if (Array.isArray(row.names)) {
    return row.names.map((n: unknown) => String(n ?? ""));
  }
  return [];
}

export function toCatalogLedgerCategoryTemplate(
  row: Row,
): CatalogLedgerCategoryTemplate {
  return {
    id: text(row.id),
    name: text(row.name),
    names: templateNamesFromRow(row),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

const BANKS_SQL = `SELECT id, name, typical_statement_day, updated_at, is_deleted
   FROM banks
   WHERE user_id = ?
   ORDER BY name COLLATE NOCASE`;

const FUNDING_SQL = `SELECT id, name, kind, bank_id, currency, balance, card_last4,
          can_pay, updated_at, is_deleted
   FROM funding_locations
   WHERE user_id = ?
   ORDER BY name COLLATE NOCASE`;

const GROUPS_SQL = `SELECT id, name, updated_at, is_deleted
   FROM category_groups
   WHERE user_id = ?
   ORDER BY name COLLATE NOCASE`;

const CATEGORIES_SQL = `SELECT c.id, c.group_id, c.name, c.type, c.updated_at, c.is_deleted
   FROM categories c
   LEFT JOIN category_groups g ON g.user_id = c.user_id AND g.id = c.group_id
   WHERE c.user_id = ?
   ORDER BY g.name COLLATE NOCASE, c.name COLLATE NOCASE`;

const TANK_TYPES_SQL = `SELECT id, name, classification, can_payoff, can_use_for_investment,
          updated_at, is_deleted
   FROM tank_types
   WHERE user_id = ?
   ORDER BY name COLLATE NOCASE`;

const LEDGER_CATEGORY_TEMPLATES_SQL = `SELECT id, name, names_json, updated_at, is_deleted
   FROM ledger_category_templates
   WHERE user_id = ?
   ORDER BY name COLLATE NOCASE`;

export async function listBanks(
  db: D1Database,
  userId: string,
): Promise<CatalogBank[]> {
  const { results } = await db.prepare(BANKS_SQL).bind(userId).all<Row>();
  return (results || []).map(toCatalogBank);
}

export async function listFundingLocations(
  db: D1Database,
  userId: string,
): Promise<CatalogFundingLocation[]> {
  const { results } = await db.prepare(FUNDING_SQL).bind(userId).all<Row>();
  return (results || []).map(toCatalogFundingLocation);
}

export async function listCategoryCatalog(
  db: D1Database,
  userId: string,
): Promise<CatalogCategoryPayload> {
  const [groupRows, categoryRows] = await Promise.all([
    db.prepare(GROUPS_SQL).bind(userId).all<Row>(),
    db.prepare(CATEGORIES_SQL).bind(userId).all<Row>(),
  ]);
  return {
    groups: (groupRows.results || []).map(toCatalogGroup),
    categories: (categoryRows.results || []).map(toCatalogCategory),
  };
}

export async function listTankTypes(
  db: D1Database,
  userId: string,
): Promise<CatalogTankType[]> {
  const { results } = await db.prepare(TANK_TYPES_SQL).bind(userId).all<Row>();
  return (results || []).map(toCatalogTankType);
}

export async function listLedgerCategoryTemplates(
  db: D1Database,
  userId: string,
): Promise<CatalogLedgerCategoryTemplate[]> {
  const { results } = await db
    .prepare(LEDGER_CATEGORY_TEMPLATES_SQL)
    .bind(userId)
    .all<Row>();
  return (results || []).map(toCatalogLedgerCategoryTemplate);
}

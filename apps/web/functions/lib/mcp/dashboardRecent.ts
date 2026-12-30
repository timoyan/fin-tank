/**
 * Dashboard recent cash + invest strips from D1 (sync unchanged).
 */
import { formatInvestInstrumentLabel } from "#fn/mcp/investYearStats";

export const DASHBOARD_RECENT_DEFAULT_LIMIT = 5;
export const DASHBOARD_RECENT_MAX_LIMIT = 20;

const KIND_LABEL: Record<string, string> = {
  buy: "買入",
  sell: "賣出",
  dividend: "配息",
  fee: "手續費",
  realized: "已實現損益",
};

export type RecentCashRow = {
  id: string;
  date: string;
  amount: number;
  currency: string;
  category_id: string | null;
  category_name: string | null;
  source_funding_id?: string | null;
  funding_name?: string | null;
  description: string | null;
  kind: string;
};

export type RecentInvestRow = {
  id: string;
  date: string;
  amount: number;
  currency: string;
  kind: string;
  kind_label: string;
  instrument_label: string | null;
  quantity: number | null;
  source_funding_id?: string | null;
  funding_name?: string | null;
};

export type DashboardRecent = {
  cash: RecentCashRow[];
  invest: RecentInvestRow[];
};

export function parseRecentLimit(raw: string | null): number | null {
  if (raw == null || raw === "") return DASHBOARD_RECENT_DEFAULT_LIMIT;
  const n = Number(raw);
  if (
    !Number.isInteger(n) ||
    n < 1 ||
    n > DASHBOARD_RECENT_MAX_LIMIT ||
    raw !== String(n)
  ) {
    return null;
  }
  return n;
}

export function investKindLabel(kind: string | null | undefined): string {
  const k = kind || "cash";
  return KIND_LABEL[k] || k;
}

type CashDbRow = {
  id: string;
  date: string;
  amount: number;
  currency: string;
  category_id: string | null;
  category_name: string | null;
  source_funding_id?: string | null;
  funding_name?: string | null;
  description: string | null;
  kind: string | null;
};

type InvestDbRow = {
  id: string;
  date: string;
  amount: number;
  currency: string;
  kind: string | null;
  quantity: number | null;
  source_funding_id?: string | null;
  funding_name?: string | null;
  instrument_symbol: string | null;
  instrument_name: string | null;
  instrument_deleted: number | null;
};

/** Pure helpers for tests — map DB rows after SQL already filtered. */
export function mapCashRows(rows: ReadonlyArray<CashDbRow>): RecentCashRow[] {
  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    amount: Number(r.amount) || 0,
    currency: r.currency || "TWD",
    category_id: r.category_id,
    category_name: r.category_name,
    source_funding_id: r.source_funding_id ?? null,
    funding_name: r.funding_name ?? null,
    description: r.description,
    kind: r.kind || "cash",
  }));
}

export function mapInvestRows(
  rows: ReadonlyArray<InvestDbRow>,
): RecentInvestRow[] {
  return rows.map((r) => {
    const kind = r.kind || "buy";
    const qty =
      r.quantity != null && Number.isFinite(Number(r.quantity))
        ? Number(r.quantity)
        : null;
    const label =
      r.instrument_deleted === 1
        ? null
        : formatInvestInstrumentLabel(r.instrument_symbol, r.instrument_name) ||
          null;
    return {
      id: r.id,
      date: r.date,
      amount: Number(r.amount) || 0,
      currency: r.currency || "TWD",
      kind,
      kind_label: investKindLabel(kind),
      instrument_label: label || null,
      quantity: qty,
      source_funding_id: r.source_funding_id ?? null,
      funding_name: r.funding_name ?? null,
    };
  });
}

export async function listDashboardRecent(
  db: D1Database,
  userId: string,
  limit: number = DASHBOARD_RECENT_DEFAULT_LIMIT,
): Promise<DashboardRecent> {
  const cap = Math.min(
    Math.max(1, Math.floor(limit)),
    DASHBOARD_RECENT_MAX_LIMIT,
  );

  const cashPromise = db
    .prepare(
      `SELECT t.id, t.date, t.amount, t.currency, t.category_id, t.description, t.kind,
              t.source_funding_id,
              c.name AS category_name,
              f.name AS funding_name
       FROM transactions t
       LEFT JOIN categories c
         ON c.user_id = t.user_id AND c.id = t.category_id
       LEFT JOIN funding_locations f
         ON f.user_id = t.user_id AND f.id = t.source_funding_id AND f.is_deleted = 0
       WHERE t.user_id = ?
         AND t.is_deleted = 0
         AND (t.kind IS NULL OR t.kind NOT IN ('buy','sell','dividend','fee','realized'))
       ORDER BY t.date DESC, t.updated_at DESC, t.id DESC
       LIMIT ?`,
    )
    .bind(userId, cap)
    .all<CashDbRow>();

  const investPromise = db
    .prepare(
      `SELECT t.id, t.date, t.amount, t.currency, t.kind, t.quantity,
              t.source_funding_id,
              f.name AS funding_name,
              i.symbol AS instrument_symbol,
              i.name AS instrument_name,
              i.is_deleted AS instrument_deleted
       FROM transactions t
       LEFT JOIN funding_locations f
         ON f.user_id = t.user_id AND f.id = t.source_funding_id AND f.is_deleted = 0
       LEFT JOIN positions p
         ON p.user_id = t.user_id AND p.id = t.position_id
       LEFT JOIN instruments i
         ON i.user_id = p.user_id AND i.id = p.instrument_id
       WHERE t.user_id = ?
         AND t.is_deleted = 0
         AND t.kind IN ('buy','sell','dividend','fee','realized')
       ORDER BY t.date DESC, t.updated_at DESC, t.id DESC
       LIMIT ?`,
    )
    .bind(userId, cap)
    .all<InvestDbRow>();

  const [cashRes, investRes] = await Promise.all([cashPromise, investPromise]);
  return {
    cash: mapCashRows(cashRes.results || []),
    invest: mapInvestRows(investRes.results || []),
  };
}

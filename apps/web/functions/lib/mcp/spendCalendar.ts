import { isExcludedFromMonthStats } from "#fn/mcp/projections";

export type SpendCalendarRow = {
  id: string;
  date: string;
  amount: number;
  currency: string;
  category_id: string | null;
  category_name: string | null;
  dest_funding_id: string | null;
  description: string | null;
  kind: string;
  updated_at: number;
};

export type SpendCalendarMonth = {
  month: string;
  items: SpendCalendarRow[];
};

/** Soft ceiling — busy personal months stay far below; over → hard error. */
export const SPEND_CALENDAR_HARD_CAP = 2000;

const MONTH_RE = /^(\d{4})-(\d{2})$/;

export function parseCalendarMonth(
  raw: string | null,
): { month: string; start: string; endExclusive: string } | null {
  if (!raw) return null;
  const m = MONTH_RE.exec(raw);
  if (!m) return null;
  const year = Number(m[1]);
  const mon = Number(m[2]);
  if (
    !Number.isInteger(year) ||
    year < 1970 ||
    year > 2100 ||
    mon < 1 ||
    mon > 12
  ) {
    return null;
  }
  const month = `${String(year).padStart(4, "0")}-${String(mon).padStart(2, "0")}`;
  const start = `${month}-01`;
  const endExclusive =
    mon === 12
      ? `${year + 1}-01-01`
      : `${String(year).padStart(4, "0")}-${String(mon + 1).padStart(2, "0")}-01`;
  return { month, start, endExclusive };
}

type DbRow = {
  id: string;
  date: string;
  amount: number;
  currency: string;
  category_id: string | null;
  category_name: string | null;
  group_name: string | null;
  dest_funding_id: string | null;
  description: string | null;
  kind: string | null;
  updated_at: number;
};

export class SpendCalendarOverflowError extends Error {
  constructor(month: string) {
    super(
      `spend calendar month ${month} exceeds ${SPEND_CALENDAR_HARD_CAP} rows`,
    );
    this.name = "SpendCalendarOverflowError";
  }
}

/**
 * Personal spend-calendar rows for one YYYY-MM.
 * Includes transfers; excludes soft-delete, buy/sell, 系統／初始化.
 */
export async function listSpendCalendarMonth(
  db: D1Database,
  userId: string,
  monthRaw: string,
  allowedFundingIds?: readonly string[],
): Promise<SpendCalendarMonth> {
  const parsed = parseCalendarMonth(monthRaw);
  if (!parsed) {
    throw new Error("invalid month");
  }
  const { month, start, endExclusive } = parsed;
  if (allowedFundingIds !== undefined && allowedFundingIds.length === 0) {
    return { month, items: [] };
  }

  const binds: unknown[] = [userId, start, endExclusive];
  let fundingClause = "";
  if (allowedFundingIds !== undefined) {
    const placeholders = allowedFundingIds.map(() => "?").join(",");
    fundingClause = ` AND (t.source_funding_id IN (${placeholders}) OR t.dest_funding_id IN (${placeholders}))`;
    binds.push(...allowedFundingIds, ...allowedFundingIds);
  }
  binds.push(SPEND_CALENDAR_HARD_CAP + 1);

  const { results } = await db
    .prepare(
      `SELECT t.id, t.date, t.amount, t.currency,
              t.category_id, c.name AS category_name, g.name AS group_name,
              t.dest_funding_id, t.description, t.kind, t.updated_at
       FROM transactions t
       LEFT JOIN categories c
         ON c.user_id = t.user_id AND c.id = t.category_id
       LEFT JOIN category_groups g
         ON g.user_id = c.user_id AND g.id = c.group_id
       WHERE t.user_id = ?
         AND t.is_deleted = 0
         AND t.date >= ? AND t.date < ?
         AND (t.kind IS NULL OR (t.kind != 'buy' AND t.kind != 'sell'))${fundingClause}
       ORDER BY t.date ASC, t.updated_at DESC, t.id DESC
       LIMIT ?`,
    )
    .bind(...binds)
    .all<DbRow>();

  const rows = results || [];
  if (rows.length > SPEND_CALENDAR_HARD_CAP) {
    throw new SpendCalendarOverflowError(month);
  }

  const items: SpendCalendarRow[] = [];
  for (const r of rows) {
    if (isExcludedFromMonthStats(r.category_name || "", r.group_name)) {
      continue;
    }
    items.push({
      id: r.id,
      date: r.date,
      amount: r.amount,
      currency: r.currency || "TWD",
      category_id: r.category_id,
      category_name: r.category_name,
      dest_funding_id: r.dest_funding_id,
      description: r.description,
      kind: r.kind || "cash",
      updated_at: r.updated_at || 0,
    });
  }

  return { month, items };
}

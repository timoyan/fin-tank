/** Personal finance read-only tools for practice chat reads. */
import { listFundingLocations } from "#fn/mcp/catalog";
import { sumAssetTanksTwd, sumNetWorthTwd } from "#fn/mcp/netWorth";
import {
  currentTaipeiMonth,
  loadExchangeRates,
  personalPositionsMarketTwd,
} from "#fn/mcp/projections";
import {
  parseCalendarMonth,
  type SpendCalendarMonth,
} from "#fn/mcp/spendCalendar";
import { getYearCashflowStats } from "#fn/mcp/yearStats";
import { sharedEquityForUser } from "#fn/sharedEquity";

/** Raw rows overflow the model context; hand it category totals + top rows. */
export function spendDigest({ month, items }: SpendCalendarMonth) {
  const categoryOf = (r: SpendCalendarMonth["items"][number]) =>
    r.kind === "transfer" || r.dest_funding_id !== null
      ? "轉帳"
      : (r.category_name ?? "未分類");
  const cats = new Map<
    string,
    { category: string; currency: string; count: number; sum: number }
  >();
  for (const r of items) {
    const category = categoryOf(r);
    const key = `${category}\u0000${r.currency}`;
    const c = cats.get(key) ?? {
      category,
      currency: r.currency,
      count: 0,
      sum: 0,
    };
    c.count += 1;
    c.sum += r.amount;
    cats.set(key, c);
  }
  const largest = [...items]
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
    .slice(0, 12)
    .map((r) => {
      const editableCash =
        r.dest_funding_id === null && (!r.kind || r.kind === "cash");
      return {
        ...(editableCash && r.id ? { id: r.id } : {}),
        date: r.date,
        amount: r.amount,
        currency: r.currency,
        kind: r.kind,
        category: categoryOf(r),
        description: r.description?.slice(0, 40) ?? null,
      };
    });
  return {
    month,
    count: items.length,
    by_category: [...cats.values()],
    largest,
  };
}

type CashflowMonths = Awaited<
  ReturnType<typeof getYearCashflowStats>
>["months"];

// by_category carries category_id, not a name; the model can't use it.
// Months after the current Taipei month have no data yet; drop them.
export const slimMonths = (months: CashflowMonths) =>
  months
    .filter((m) => m.month <= currentTaipeiMonth())
    .map(({ month, income_twd, expense_twd, net_twd, investment_pnl_twd }) => ({
      month,
      income_twd,
      expense_twd,
      net_twd,
      investment_pnl_twd,
    }));

/** from/to: both required, inclusive, at most two calendar years. */
export async function cashflowSpan(
  db: D1Database,
  userId: string,
  rawFrom: unknown,
  rawTo: unknown,
): Promise<string> {
  const ym = (v: unknown) =>
    typeof v === "string" ? (parseCalendarMonth(v)?.month ?? null) : null;
  const from = ym(rawFrom);
  const to = ym(rawTo);
  if (from === null || to === null)
    return "from 與 to 須同時提供，格式 YYYY-MM";
  if (to < from) return "to 不可早於 from";
  const y0 = Number(from.slice(0, 4));
  const y1 = Number(to.slice(0, 4));
  if (y1 - y0 > 1) return "from 到 to 最多跨兩個日曆年";
  const years = Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i);
  const parts = await Promise.all(
    years.map((y) => getYearCashflowStats(db, userId, y)),
  );
  const months: CashflowMonths = parts.flatMap((p) => p.months);
  return JSON.stringify({
    from,
    to,
    months: slimMonths(months.filter((m) => m.month >= from && m.month <= to)),
  });
}

const FIND_NEED = "請指出日期、金額、科目或水箱";
const DATE_ERROR = "date 須為 YYYY-MM-DD";
const AMOUNT_ERROR = "amount 須為數字";
const CATEGORY_ERROR = "category 須為文字";
const TANK_ERROR = "tank 須為文字";

type Opt<T> =
  { ok: true; value: T | undefined } | { ok: false; message: string };

/** Present non-string → error (do not widen the query). */
function optString(v: unknown, bad: string): Opt<string> {
  if (v === undefined || v === null) return { ok: true, value: undefined };
  if (typeof v !== "string") return { ok: false, message: bad };
  const s = v.trim();
  return { ok: true, value: s || undefined };
}

/** Present non-finite → error. Blank string is omitted. */
function optAmount(v: unknown): Opt<number> {
  if (v === undefined || v === null || v === "") {
    return { ok: true, value: undefined };
  }
  if (typeof v === "number") {
    return Number.isFinite(v)
      ? { ok: true, value: Math.abs(v) }
      : { ok: false, message: AMOUNT_ERROR };
  }
  if (typeof v === "string") {
    const s = v.trim();
    if (!s) return { ok: true, value: undefined };
    const n = Number(s);
    return Number.isFinite(n)
      ? { ok: true, value: Math.abs(n) }
      : { ok: false, message: AMOUNT_ERROR };
  }
  return { ok: false, message: AMOUNT_ERROR };
}

/** Cash rows only; never listTransactions (that can dump a whole month). */
export async function findPersonalTx(
  db: D1Database,
  userId: string,
  args: Record<string, unknown>,
): Promise<string> {
  const dateR = optString(args.date, DATE_ERROR);
  if (!dateR.ok) return dateR.message;
  const amountR = optAmount(args.amount);
  if (!amountR.ok) return amountR.message;
  const categoryR = optString(args.category, CATEGORY_ERROR);
  if (!categoryR.ok) return categoryR.message;
  const tankR = optString(args.tank, TANK_ERROR);
  if (!tankR.ok) return tankR.message;

  const date = dateR.value;
  const amount = amountR.value;
  const category = categoryR.value;
  const tank = tankR.value;
  if (!date && amount === undefined && !category && !tank) return FIND_NEED;
  if (date) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!m) return DATE_ERROR;
    const y = Number(m[1]);
    const mon = Number(m[2]);
    const day = Number(m[3]);
    const dt = new Date(Date.UTC(y, mon - 1, day));
    if (
      mon < 1 ||
      mon > 12 ||
      dt.getUTCFullYear() !== y ||
      dt.getUTCMonth() !== mon - 1 ||
      dt.getUTCDate() !== day
    ) {
      return DATE_ERROR;
    }
  }

  const { results } = await db
    .prepare(
      `SELECT t.id AS id, t.date AS date, t.amount AS amount, t.currency AS currency,
              c.name AS category_name, f.name AS funding_name
         FROM transactions t
         LEFT JOIN categories c
           ON c.user_id = t.user_id AND c.id = t.category_id
         LEFT JOIN category_groups g
           ON g.user_id = c.user_id AND g.id = c.group_id
         LEFT JOIN funding_locations f
           ON f.user_id = t.user_id AND f.id = t.source_funding_id
        WHERE t.user_id = ?
          AND t.is_deleted = 0
          AND (t.kind IS NULL OR t.kind = '' OR t.kind = 'cash')
          AND t.dest_funding_id IS NULL
          AND IFNULL(TRIM(c.name), '') != '初始化'
          AND IFNULL(TRIM(g.name), '') != '系統'
          AND (? IS NULL OR t.date = ?)
          AND (? IS NULL OR ABS(t.amount) = ?)
          AND (? IS NULL OR c.name = ? COLLATE NOCASE)
          AND (? IS NULL OR f.name = ? COLLATE NOCASE)
        ORDER BY t.date DESC, t.updated_at DESC, t.id DESC
        LIMIT 6`,
    )
    .bind(
      userId,
      date ?? null,
      date ?? null,
      amount ?? null,
      amount ?? null,
      category ?? null,
      category ?? null,
      tank ?? null,
      tank ?? null,
    )
    .all<{
      id: string;
      date: string;
      amount: number;
      currency: string;
      category_name: string | null;
      funding_name: string | null;
    }>();

  const rows = results || [];
  const more = rows.length > 5;
  const items = rows.slice(0, 5).map((r) => ({
    id: r.id,
    date: r.date,
    amount: Number(r.amount) || 0,
    currency: r.currency || "TWD",
    category: r.category_name ?? "未分類",
    tank: r.funding_name ?? "未命名",
  }));
  return JSON.stringify({ items, more });
}

async function loadBalancesPayload(
  db: D1Database,
  userId: string,
): Promise<{
  content: string;
  tanks: Awaited<ReturnType<typeof listFundingLocations>>;
  positionsMarketTwd: number;
}> {
  // Avoid getPersonalSnapshot: it also pulls month stats and the latest 10 txs.
  const rates = await loadExchangeRates(db);
  const [tanks, positionsMarketTwd, sharedBooksTwd] = await Promise.all([
    listFundingLocations(db, userId, rates),
    personalPositionsMarketTwd(db, userId, rates),
    sharedEquityForUser(db, userId, rates),
  ]);
  const tanksTwd = sumAssetTanksTwd(tanks);
  return {
    tanks,
    positionsMarketTwd,
    content: JSON.stringify({
      net_worth_twd: sumNetWorthTwd(
        tanksTwd,
        positionsMarketTwd,
        sharedBooksTwd,
      ),
      shared_books_twd: sharedBooksTwd,
      tanks: tanks
        .filter((t) => t.kind !== "credit_card")
        .map((t) => ({
          name: t.name,
          currency: t.currency,
          balance: t.balance_native,
        })),
    }),
  };
}

export async function getBalances(
  db: D1Database,
  userId: string,
): Promise<string> {
  const { content } = await loadBalancesPayload(db, userId);
  return content;
}

/** Same JSON string as `getBalances`, plus raw rows for widget builders. */
export async function getBalancesWithWidget(
  db: D1Database,
  userId: string,
): Promise<{
  content: string;
  tanks: Awaited<ReturnType<typeof listFundingLocations>>;
  positionsMarketTwd: number;
}> {
  return loadBalancesPayload(db, userId);
}

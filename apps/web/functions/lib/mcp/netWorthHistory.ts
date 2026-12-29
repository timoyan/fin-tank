/**
 * Monthly personal net worth & open loan snapshots (D1).
 * 142-net-worth-history
 */
import currency from "currency.js";
import { getNetWorthSnapshot } from "#fn/mcp/netWorth";
import {
  currentTaipeiMonth,
  type ExchangeRatesMap,
  loadExchangeRates,
  todayTaipeiYmd,
  toTwd,
} from "#fn/mcp/projections";

export type NetWorthSnapshotSource = "auto" | "manual";

export interface NetWorthSnapshotInput {
  tanks_twd: number;
  portfolio_twd: number;
  shared_books_twd: number;
  loans_twd: number;
}

export interface NetWorthSnapshotRow {
  user_id: string;
  year_month: string;
  tanks_twd: number;
  portfolio_twd: number;
  shared_books_twd: number;
  loans_twd: number;
  source: string;
  captured_at: number;
}

export interface NetWorthSnapshotRecord extends NetWorthSnapshotInput {
  year_month: string;
  total_twd: number;
  net_after_loans_twd: number;
  source: NetWorthSnapshotSource;
  captured_at: number;
}

const VALID_YEAR_MONTH_RE = /^(19[7-9]\d|20\d{2}|2100)-(0[1-9]|1[0-2])$/;
const MAX_ABS_AMOUNT = 1_000_000_000_000;

export function isValidYearMonth(month: string): boolean {
  return VALID_YEAR_MONTH_RE.test(month);
}

export function isFutureYearMonth(
  month: string,
  nowMs: number = Date.now(),
): boolean {
  return month > currentTaipeiMonth(nowMs);
}

/**
 * Previous calendar month relative to Asia/Taipei current date (e.g. 2027-01-01 -> "2026-12").
 */
export function previousTaipeiMonth(nowMs: number = Date.now()): string {
  const ymd = todayTaipeiYmd(nowMs);
  const year = Number.parseInt(ymd.slice(0, 4), 10);
  const month = Number.parseInt(ymd.slice(5, 7), 10);
  if (month === 1) {
    return `${year - 1}-12`;
  }
  return `${year}-${String(month - 1).padStart(2, "0")}`;
}

/**
 * True when the calendar day in Asia/Taipei is the 1st of the month.
 */
export function isTaipeiFirstOfMonth(nowMs: number = Date.now()): boolean {
  return todayTaipeiYmd(nowMs).endsWith("-01");
}

export function normalizeSnapshotSource(
  source: string,
): NetWorthSnapshotSource {
  return source === "manual" ? "manual" : "auto";
}

export function roundMoney(value: number): number {
  return currency(value).value;
}

export function toSnapshotRecord(
  row: Omit<NetWorthSnapshotRow, "user_id">,
): NetWorthSnapshotRecord {
  const tanks_twd = roundMoney(Number(row.tanks_twd) || 0);
  const portfolio_twd = roundMoney(Number(row.portfolio_twd) || 0);
  const shared_books_twd = roundMoney(Number(row.shared_books_twd) || 0);
  const loans_twd = roundMoney(Number(row.loans_twd) || 0);
  const total_twd = currency(tanks_twd)
    .add(portfolio_twd)
    .add(shared_books_twd).value;
  const net_after_loans_twd = currency(total_twd).subtract(loans_twd).value;
  return {
    year_month: row.year_month,
    tanks_twd,
    portfolio_twd,
    shared_books_twd,
    loans_twd,
    total_twd,
    net_after_loans_twd,
    source: normalizeSnapshotSource(row.source),
    captured_at: Number(row.captured_at) || 0,
  };
}

export function validateSnapshotInput(
  body: unknown,
): { ok: true; value: NetWorthSnapshotInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "請求內容須為 JSON 物件" };
  }
  const rec = body as Record<string, unknown>;
  const fields: ReadonlyArray<{
    key: keyof NetWorthSnapshotInput;
    label: string;
    allowNegative: boolean;
  }> = [
    { key: "tanks_twd", label: "水箱金額", allowNegative: true },
    { key: "portfolio_twd", label: "個人持倉市值", allowNegative: false },
    { key: "shared_books_twd", label: "共享投資權益", allowNegative: false },
    { key: "loans_twd", label: "進行中貸款餘額", allowNegative: false },
  ];

  const out: Partial<NetWorthSnapshotInput> = {};
  for (const field of fields) {
    const raw = rec[field.key];
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
      return { ok: false, error: `${field.label} 須為有效數字` };
    }
    if (Math.abs(raw) > MAX_ABS_AMOUNT) {
      return { ok: false, error: `${field.label} 超出允許範圍` };
    }
    if (!field.allowNegative && raw < 0) {
      return { ok: false, error: `${field.label} 不可為負數` };
    }
    out[field.key] = roundMoney(raw);
  }

  return { ok: true, value: out as NetWorthSnapshotInput };
}

export function sumOpenLoansTwd(
  rows: ReadonlyArray<{ balance: number | null; currency: string | null }>,
  rates: ExchangeRatesMap,
): number {
  let total = currency(0);
  for (const row of rows) {
    const native = Math.max(0, Number(row.balance) || 0);
    if (native === 0) continue;
    total = total.add(toTwd(native, row.currency || "TWD", rates));
  }
  return total.value;
}

export async function openLoansTotalTwd(
  db: D1Database,
  userId: string,
  rates: ExchangeRatesMap,
): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT balance, currency
       FROM loans
       WHERE user_id = ? AND is_deleted = 0 AND status = 'open'`,
    )
    .bind(userId)
    .all<{ balance: number | null; currency: string | null }>();
  return sumOpenLoansTwd(results || [], rates);
}

export async function computeCurrentNetWorthComponents(
  db: D1Database,
  userId: string,
  preloadedRates?: ExchangeRatesMap,
): Promise<NetWorthSnapshotInput> {
  const rates = preloadedRates ?? (await loadExchangeRates(db));
  const [netWorth, loans_twd] = await Promise.all([
    getNetWorthSnapshot(db, userId, rates),
    openLoansTotalTwd(db, userId, rates),
  ]);
  return {
    tanks_twd: roundMoney(netWorth.tanks),
    portfolio_twd: roundMoney(netWorth.portfolio),
    shared_books_twd: roundMoney(netWorth.shared_books),
    loans_twd: roundMoney(loans_twd),
  };
}

export interface SnapshotCaptureResult {
  status: "captured" | "skipped_manual";
}

export interface MonthlyBatchCaptureSummary {
  target_month: string;
  total_users: number;
  captured: number;
  skipped_manual: number;
  failed: number;
}

/**
 * Atomically capture live net worth snapshot for `targetMonth` as source = 'auto'.
 * Never overwrites an existing row with source = 'manual'.
 */
export async function captureSnapshotForMonth(
  db: D1Database,
  userId: string,
  targetMonth: string,
  nowMs: number = Date.now(),
  preloadedRates?: ExchangeRatesMap,
): Promise<SnapshotCaptureResult> {
  const parts = await computeCurrentNetWorthComponents(
    db,
    userId,
    preloadedRates,
  );

  const res = await db
    .prepare(
      `INSERT INTO net_worth_snapshots
         (user_id, year_month, tanks_twd, portfolio_twd, shared_books_twd, loans_twd, source, captured_at)
       VALUES (?, ?, ?, ?, ?, ?, 'auto', ?)
       ON CONFLICT(user_id, year_month) DO UPDATE SET
         tanks_twd = excluded.tanks_twd,
         portfolio_twd = excluded.portfolio_twd,
         shared_books_twd = excluded.shared_books_twd,
         loans_twd = excluded.loans_twd,
         source = 'auto',
         captured_at = excluded.captured_at
       WHERE net_worth_snapshots.source = 'auto'`,
    )
    .bind(
      userId,
      targetMonth,
      parts.tanks_twd,
      parts.portfolio_twd,
      parts.shared_books_twd,
      parts.loans_twd,
      nowMs,
    )
    .run();

  return {
    status: (res.meta?.changes ?? 0) > 0 ? "captured" : "skipped_manual",
  };
}

/**
 * Batch capture snapshots for all users (used by monthly scheduled cron).
 * Loads exchange rates once and isolates per-user errors.
 */
export async function captureMonthlySnapshotsForAllUsers(
  db: D1Database,
  targetMonth: string,
  nowMs: number = Date.now(),
): Promise<MonthlyBatchCaptureSummary> {
  const rates = await loadExchangeRates(db);
  const { results } = await db
    .prepare("SELECT id FROM users ORDER BY id ASC")
    .all<{ id: string }>();
  const users = results || [];

  let captured = 0;
  let skipped_manual = 0;
  let failed = 0;

  for (const user of users) {
    try {
      const outcome = await captureSnapshotForMonth(
        db,
        user.id,
        targetMonth,
        nowMs,
        rates,
      );
      if (outcome.status === "captured") {
        captured += 1;
      } else {
        skipped_manual += 1;
      }
    } catch (err) {
      console.error(
        "[cron:net-worth-snapshot] failed for user",
        user.id,
        err instanceof Error ? err.message : String(err),
      );
      failed += 1;
    }
  }

  return {
    target_month: targetMonth,
    total_users: users.length,
    captured,
    skipped_manual,
    failed,
  };
}

/**
 * Force refresh current Taipei month snapshot unconditionally and set source = 'auto'.
 */
export async function refreshCurrentNetWorthSnapshot(
  db: D1Database,
  userId: string,
  nowMs: number = Date.now(),
): Promise<{ current_month: string; snapshot: NetWorthSnapshotRecord }> {
  const currentMonth = currentTaipeiMonth(nowMs);
  const parts = await computeCurrentNetWorthComponents(db, userId);

  await db
    .prepare(
      `INSERT INTO net_worth_snapshots
         (user_id, year_month, tanks_twd, portfolio_twd, shared_books_twd, loans_twd, source, captured_at)
       VALUES (?, ?, ?, ?, ?, ?, 'auto', ?)
       ON CONFLICT(user_id, year_month) DO UPDATE SET
         tanks_twd = excluded.tanks_twd,
         portfolio_twd = excluded.portfolio_twd,
         shared_books_twd = excluded.shared_books_twd,
         loans_twd = excluded.loans_twd,
         source = 'auto',
         captured_at = excluded.captured_at`,
    )
    .bind(
      userId,
      currentMonth,
      parts.tanks_twd,
      parts.portfolio_twd,
      parts.shared_books_twd,
      parts.loans_twd,
      nowMs,
    )
    .run();

  return {
    current_month: currentMonth,
    snapshot: toSnapshotRecord({
      year_month: currentMonth,
      ...parts,
      source: "auto",
      captured_at: nowMs,
    }),
  };
}

export async function listNetWorthSnapshots(
  db: D1Database,
  userId: string,
): Promise<NetWorthSnapshotRecord[]> {
  const { results } = await db
    .prepare(
      `SELECT year_month, tanks_twd, portfolio_twd, shared_books_twd, loans_twd, source, captured_at
       FROM net_worth_snapshots
       WHERE user_id = ?
       ORDER BY year_month ASC`,
    )
    .bind(userId)
    .all<Omit<NetWorthSnapshotRow, "user_id">>();
  return (results || []).map(toSnapshotRecord);
}

export async function upsertManualNetWorthSnapshot(
  db: D1Database,
  userId: string,
  yearMonth: string,
  input: NetWorthSnapshotInput,
  nowMs: number = Date.now(),
): Promise<NetWorthSnapshotRecord> {
  await db
    .prepare(
      `INSERT INTO net_worth_snapshots
         (user_id, year_month, tanks_twd, portfolio_twd, shared_books_twd, loans_twd, source, captured_at)
       VALUES (?, ?, ?, ?, ?, ?, 'manual', ?)
       ON CONFLICT(user_id, year_month) DO UPDATE SET
         tanks_twd = excluded.tanks_twd,
         portfolio_twd = excluded.portfolio_twd,
         shared_books_twd = excluded.shared_books_twd,
         loans_twd = excluded.loans_twd,
         source = 'manual',
         captured_at = excluded.captured_at`,
    )
    .bind(
      userId,
      yearMonth,
      input.tanks_twd,
      input.portfolio_twd,
      input.shared_books_twd,
      input.loans_twd,
      nowMs,
    )
    .run();

  return toSnapshotRecord({
    year_month: yearMonth,
    ...input,
    source: "manual",
    captured_at: nowMs,
  });
}

export async function deleteNetWorthSnapshot(
  db: D1Database,
  userId: string,
  yearMonth: string,
): Promise<boolean> {
  const result = await db
    .prepare(
      `DELETE FROM net_worth_snapshots
       WHERE user_id = ? AND year_month = ?`,
    )
    .bind(userId, yearMonth)
    .run();
  return (result.meta?.changes ?? 0) > 0;
}

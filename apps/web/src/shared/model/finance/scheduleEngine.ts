import { tankMirrorFromFunding } from "@/shared/model/finance/fundingKinds";
import { todayLocalYmd } from "@/shared/model/finance/scheduleTime";
import { canUseForInvestment } from "@/shared/model/finance/tankTypes";
import type {
  CategoryItem,
  Instrument,
  ScheduleRule,
  SystemState,
  Transaction,
} from "@/shared/model/finance/types";
/** 決定性交易 id：同一排程同一日永遠相同 */
export function occurrenceTxId(
  ruleId: string,
  date: string,
  suffix?: string,
): string {
  return suffix
    ? `schedtx-${ruleId}-${date}-${suffix}`
    : `schedtx-${ruleId}-${date}`;
}

function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function clampDay(year: number, monthIndex: number, day: number): number {
  return Math.min(day, daysInMonth(year, monthIndex));
}

function addDays(d: Date, n: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + n);
  return next;
}

function compareYmd(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function addYearsMonthsWeeksDays(
  base: Date,
  years: number,
  months: number,
  weeks: number,
  days: number,
): Date {
  const y0 = base.getFullYear() + years;
  let m = base.getMonth() + months;
  const y = y0 + Math.floor(m / 12);
  m = ((m % 12) + 12) % 12;
  const dom = clampDay(y, m, base.getDate());
  const next = new Date(y, m, dom);
  next.setDate(next.getDate() + weeks * 7 + days);
  return next;
}

function enumerateDaily(
  rule: ScheduleRule,
  rangeStart: string,
  endCap: string,
  interval: number,
): string[] {
  const out: string[] = [];
  let cursor = parseYmd(rule.startDate || rangeStart);
  const end = parseYmd(endCap);
  while (formatYmd(cursor) < rangeStart) {
    cursor = addDays(cursor, interval);
  }
  while (cursor <= end) {
    const ymd = formatYmd(cursor);
    if (ymd >= rangeStart && ymd <= endCap) out.push(ymd);
    cursor = addDays(cursor, interval);
  }
  return out;
}

function enumerateCustom(
  rule: ScheduleRule,
  rangeStart: string,
  endCap: string,
  interval: number,
): string[] {
  const out: string[] = [];
  const years = rule.intervalYears || 0;
  const months = rule.intervalMonths || 0;
  const weeks = rule.intervalWeeks || 0;
  let days = rule.intervalDays || 0;
  if (years === 0 && months === 0 && weeks === 0 && days === 0) {
    days = interval;
  }
  let cursor = parseYmd(rule.startDate || rangeStart);
  const end = parseYmd(endCap);
  let guard = 0;
  while (formatYmd(cursor) < rangeStart && guard < 100000) {
    cursor = addYearsMonthsWeeksDays(cursor, years, months, weeks, days);
    guard += 1;
  }
  while (cursor <= end && guard < 100000) {
    const ymd = formatYmd(cursor);
    if (ymd >= rangeStart && ymd <= endCap) out.push(ymd);
    cursor = addYearsMonthsWeeksDays(cursor, years, months, weeks, days);
    guard += 1;
  }
  return out;
}

function enumerateWeekly(
  rule: ScheduleRule,
  rangeStart: string,
  endCap: string,
  interval: number,
): string[] {
  const out: string[] = [];
  const startDt = parseYmd(rule.startDate || rangeStart);
  const weekday =
    rule.weekday != null && rule.weekday >= 0 && rule.weekday <= 6
      ? rule.weekday
      : startDt.getDay();
  let cursor = startDt;
  while (cursor.getDay() !== weekday) {
    cursor = addDays(cursor, 1);
  }
  const end = parseYmd(endCap);
  while (formatYmd(cursor) < rangeStart) {
    cursor = addDays(cursor, 7 * interval);
  }
  while (cursor <= end) {
    const ymd = formatYmd(cursor);
    if (ymd >= rangeStart && ymd <= endCap) out.push(ymd);
    cursor = addDays(cursor, 7 * interval);
  }
  return out;
}

function stepMonthly(
  y: number,
  m: number,
  interval: number,
  dom: number,
): { y: number; m: number; occ: Date } {
  const nextM = m + interval;
  const nextY = y + Math.floor(nextM / 12);
  const wrappedM = ((nextM % 12) + 12) % 12;
  return {
    y: nextY,
    m: wrappedM,
    occ: new Date(nextY, wrappedM, clampDay(nextY, wrappedM, dom)),
  };
}

function enumerateMonthly(
  rule: ScheduleRule,
  rangeStart: string,
  endCap: string,
  interval: number,
): string[] {
  const out: string[] = [];
  const startDt = parseYmd(rule.startDate || rangeStart);
  const dom =
    rule.dayOfMonth != null && rule.dayOfMonth >= 1
      ? rule.dayOfMonth
      : startDt.getDate();
  let y = startDt.getFullYear();
  let m = startDt.getMonth();
  const end = parseYmd(endCap);
  let occ = new Date(y, m, clampDay(y, m, dom));
  if (formatYmd(occ) < formatYmd(startDt)) {
    ({ y, m, occ } = stepMonthly(y, m, interval, dom));
  }
  while (occ <= end) {
    const ymd = formatYmd(occ);
    if (ymd >= rangeStart && ymd <= endCap) out.push(ymd);
    ({ y, m, occ } = stepMonthly(y, m, interval, dom));
  }
  return out;
}

function enumerateYearly(
  rule: ScheduleRule,
  rangeStart: string,
  endCap: string,
  interval: number,
): string[] {
  const out: string[] = [];
  const startDt = parseYmd(rule.startDate || rangeStart);
  const moy =
    rule.monthOfYear != null && rule.monthOfYear >= 1 && rule.monthOfYear <= 12
      ? rule.monthOfYear
      : startDt.getMonth() + 1;
  const dom =
    rule.dayOfMonth != null && rule.dayOfMonth >= 1
      ? rule.dayOfMonth
      : startDt.getDate();
  let y = startDt.getFullYear();
  const end = parseYmd(endCap);
  let occ = new Date(y, moy - 1, clampDay(y, moy - 1, dom));
  if (formatYmd(occ) < formatYmd(startDt)) {
    y += interval;
    occ = new Date(y, moy - 1, clampDay(y, moy - 1, dom));
  }
  while (occ <= end) {
    const ymd = formatYmd(occ);
    if (ymd >= rangeStart && ymd <= endCap) out.push(ymd);
    y += interval;
    occ = new Date(y, moy - 1, clampDay(y, moy - 1, dom));
  }
  return out;
}

/**
 * 列舉 [fromDate, toDate]（含）內應執行的發生日。
 * monthly／yearly：指定日遇短月改為該月最後一天。
 * custom：每隔 intervalYears／Months／Weeks／Days（舊資料僅 interval 天仍相容）。
 */
export function enumerateOccurrences(
  rule: ScheduleRule,
  fromDate: string,
  toDate: string,
): string[] {
  if (rule.is_deleted === 1) return [];
  const start = rule.startDate || fromDate;
  const endCap =
    rule.endDate && compareYmd(rule.endDate, toDate) < 0
      ? rule.endDate
      : toDate;
  const rangeStart = compareYmd(start, fromDate) > 0 ? start : fromDate;
  if (compareYmd(rangeStart, endCap) > 0) return [];

  const interval =
    Number.isFinite(rule.interval) && rule.interval > 0 ? rule.interval : 1;

  switch (rule.frequency) {
    case "daily":
      return enumerateDaily(rule, rangeStart, endCap, interval);
    case "custom":
      return enumerateCustom(rule, rangeStart, endCap, interval);
    case "weekly":
      return enumerateWeekly(rule, rangeStart, endCap, interval);
    case "monthly":
      return enumerateMonthly(rule, rangeStart, endCap, interval);
    case "yearly":
      return enumerateYearly(rule, rangeStart, endCap, interval);
    default:
      return [];
  }
}

export interface ScheduleEngineDeps {
  getState: () => SystemState;
  saveTransaction: (tx: Omit<Transaction, "updated_at">) => void;
  transferBetweenTanks: (
    sourceTankId: string,
    destTankId: string,
    amount: number,
    opts?: {
      categoryId?: string;
      description?: string | null;
      date?: string;
      currency?: string;
      id?: string;
      allowCreditCard?: boolean;
    },
  ) => void;
  buyPosition: (input: {
    instrumentId: string;
    cashTankId: string;
    quantity: number;
    amount: number;
    date?: string;
    description?: string;
    id?: string;
    positionId?: string;
  }) => void;
}

export interface RunDueResult {
  posted: number;
  skipped: number;
  warnings: string[];
}

function hasTxId(txs: Transaction[], id: string): boolean {
  return txs.some((t) => t.id === id);
}

function resolveCashAmount(
  rule: ScheduleRule,
  categories: CategoryItem[],
): number {
  const abs = Math.abs(rule.amount);
  const cat = categories.find((c) => c.id === rule.category_id);
  if (cat?.type === "income") return abs;
  if (cat?.type === "expense") return -abs;
  // 已簽章或未知：保留原值
  return rule.amount;
}

/** 補登 startDate..asOfDate（預設本地今日）所有漏掉期次。
 * 已存在同決定性 id 則跳過（不覆寫）。
 */
export function runDueSchedules(
  deps: ScheduleEngineDeps,
  asOfDate?: string,
): RunDueResult {
  const today = asOfDate || todayLocalYmd();
  const state = deps.getState();
  const warnings: string[] = [];
  let posted = 0;
  let skipped = 0;

  const active = (state.schedules || []).filter(
    (s) => s.is_deleted !== 1 && s.rule_model === "v2" && s.is_paused !== 1,
  );

  for (const rule of active) {
    const dates = enumerateOccurrences(rule, rule.startDate || today, today);
    for (const date of dates) {
      const txId = occurrenceTxId(rule.id, date);
      // 每次迴圈取最新 transactions（前一筆可能剛寫入）
      const txs = deps.getState().transactions;
      if (hasTxId(txs, txId)) {
        skipped += 1;
        continue;
      }

      if (rule.kind === "transfer") {
        if (
          !rule.dest_funding_id ||
          rule.dest_funding_id === rule.source_funding_id
        ) {
          warnings.push(`排程「${rule.name}」轉帳缺目的帳戶，略過 ${date}`);
          skipped += 1;
          continue;
        }
        deps.transferBetweenTanks(
          rule.source_funding_id,
          rule.dest_funding_id,
          Math.abs(rule.amount),
          {
            id: txId,
            date,
            currency: rule.currency,
            categoryId: rule.category_id || "system-transfer",
            description: rule.name ? `排程：${rule.name}` : "排程轉帳",
          },
        );
        posted += 1;
        continue;
      }

      if (rule.kind === "invest_buy") {
        if (!rule.instrument_id) {
          warnings.push(`排程「${rule.name}」缺投資標的，略過 ${date}`);
          skipped += 1;
          continue;
        }
        const tankTypes = deps.getState().tankTypes || [];
        const loc = (deps.getState().fundingLocations || []).find(
          (l) => l.id === rule.source_funding_id && l.is_deleted !== 1,
        );
        const tank = loc ? tankMirrorFromFunding(loc) : undefined;
        if (!tank || !canUseForInvestment(tank, tankTypes)) {
          warnings.push(
            `排程「${rule.name}」出入金帳戶不可用於投資，略過 ${date}`,
          );
          skipped += 1;
          continue;
        }
        const instrument = deps
          .getState()
          .instruments.find(
            (i: Instrument) =>
              i.id === rule.instrument_id && i.is_deleted !== 1,
          );
        if (!instrument || !(instrument.last_price > 0)) {
          warnings.push(
            `排程「${rule.name}」標的無有效 last_price，略過 ${date}`,
          );
          skipped += 1;
          continue;
        }
        const amount = Math.abs(rule.amount);
        const quantity = amount / instrument.last_price;
        deps.buyPosition({
          instrumentId: rule.instrument_id,
          cashTankId: rule.source_funding_id,
          quantity,
          amount,
          date,
          description: rule.name ? `排程：${rule.name}` : "排程定期買入",
          id: txId,
          positionId: `pos_${rule.instrument_id}`,
        });
        posted += 1;
        continue;
      }

      // cash
      if (!rule.category_id) {
        warnings.push(`排程「${rule.name}」缺科目，略過 ${date}`);
        skipped += 1;
        continue;
      }
      const amount = resolveCashAmount(rule, deps.getState().categories);
      deps.saveTransaction({
        id: txId,
        date,
        category_id: rule.category_id,
        amount,
        source_funding_id: rule.source_funding_id,
        dest_funding_id: null,
        description: rule.name ? `排程：${rule.name}` : "排程收支",
        currency: rule.currency,
        exchange_rate: 1.0,
        is_deleted: 0,
        kind: "cash",
      });
      posted += 1;
    }
  }

  return { posted, skipped, warnings };
}

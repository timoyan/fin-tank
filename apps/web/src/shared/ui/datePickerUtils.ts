const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const YM_RE = /^(\d{4})-(\d{2})$/;

export const MONTH_LABELS = [
  "1月",
  "2月",
  "3月",
  "4月",
  "5月",
  "6月",
  "7月",
  "8月",
  "9月",
  "10月",
  "11月",
  "12月",
] as const;

export const WEEKDAY_LABELS = [
  "日",
  "一",
  "二",
  "三",
  "四",
  "五",
  "六",
] as const;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function pad4(n: number): string {
  return String(n).padStart(4, "0");
}

export function formatYmd(year: number, month: number, day: number): string {
  return `${pad4(year)}-${pad2(month)}-${pad2(day)}`;
}

export function formatYm(year: number, month: number): string {
  return `${pad4(year)}-${pad2(month)}`;
}

export function parseYmdParts(
  value: string,
): { year: number; month: number; day: number } | null {
  const m = YMD_RE.exec(value);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const probe = new Date(year, month - 1, day);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function parseYmParts(
  value: string,
): { year: number; month: number } | null {
  const m = YM_RE.exec(value);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

export interface PickerDayCell {
  ymd: string;
  day: number;
  outside: boolean;
}

/** 6 rows × 7 cols calendar grid starting on Sunday, with real prev/next month dates. */
export function buildPickerDayGrid(
  year: number,
  month: number,
): PickerDayCell[][] {
  const firstDayOfWeek = new Date(year, month - 1, 1).getDay();
  const rows: PickerDayCell[][] = [];
  for (let row = 0; row < 6; row++) {
    const cells: PickerDayCell[] = [];
    for (let col = 0; col < 7; col++) {
      const offset = row * 7 + col - firstDayOfWeek;
      const d = new Date(year, month - 1, 1 + offset);
      const cellYear = d.getFullYear();
      const cellMonth = d.getMonth() + 1;
      const cellDay = d.getDate();
      cells.push({
        ymd: formatYmd(cellYear, cellMonth, cellDay),
        day: cellDay,
        outside: cellYear !== year || cellMonth !== month,
      });
    }
    rows.push(cells);
  }
  return rows;
}

export function isYmdDisabled(
  ymd: string,
  min?: string,
  max?: string,
): boolean {
  if (min && ymd < min) return true;
  if (max && ymd > max) return true;
  return false;
}

export function isYmDisabled(ym: string, min?: string, max?: string): boolean {
  if (min && ym < min) return true;
  if (max && ym > max) return true;
  return false;
}

export function getLocalTodayYmd(): string {
  const now = new Date();
  return formatYmd(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function getLocalCurrentYm(): string {
  const now = new Date();
  return formatYm(now.getFullYear(), now.getMonth() + 1);
}

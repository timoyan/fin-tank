export type MonthGridCell = {
  date: string | null;
  inMonth: boolean;
  day: number | null;
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** 週一起算月格（含前後月空白佔位） */
export function buildMonthGrid(yearMonth: string): MonthGridCell[] {
  const [ys, ms] = yearMonth.split("-");
  const year = Number(ys);
  const month = Number(ms);
  if (!year || !month || month < 1 || month > 12) return [];

  const first = new Date(year, month - 1, 1);
  const startOffset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells: MonthGridCell[] = [];

  for (let i = 0; i < startOffset; i++) {
    cells.push({ date: null, inMonth: false, day: null });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      date: `${ys}-${pad2(month)}-${pad2(d)}`,
      inMonth: true,
      day: d,
    });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ date: null, inMonth: false, day: null });
  }
  return cells;
}

/** 若月份不屬於 year，夾到同年同月號（非法月號則 01） */
export function clampMonthToYear(yearMonth: string, year: number): string {
  const parts = yearMonth.split("-");
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  if (y === year && m >= 1 && m <= 12) return yearMonth;
  const month = m >= 1 && m <= 12 ? m : 1;
  return `${year}-${pad2(month)}`;
}

/** reportYear 為今年 → 當月；否則該年 12 月 */
export function defaultCalendarMonth(
  reportYear: number,
  now: Date = new Date(),
): string {
  const cy = now.getFullYear();
  const cm = now.getMonth() + 1;
  if (reportYear === cy) return `${cy}-${pad2(cm)}`;
  return `${reportYear}-12`;
}

export function shiftCalendarMonth(yearMonth: string, delta: number): string {
  const [ys, ms] = yearMonth.split("-").map(Number);
  const d = new Date(ys, ms - 1 + delta, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function formatCalendarMonthLabel(yearMonth: string): string {
  const [ys, ms] = yearMonth.split("-");
  const m = Number(ms);
  if (!ys || !m) return yearMonth;
  return `${ys}年${m}月`;
}

/** 當月首末日 YYYY-MM-DD */
export function monthDateRange(yearMonth: string): {
  from: string;
  to: string;
} | null {
  const [ys, ms] = yearMonth.split("-");
  const year = Number(ys);
  const month = Number(ms);
  if (!year || !month || month < 1 || month > 12) return null;
  const last = new Date(year, month, 0).getDate();
  return {
    from: `${ys}-${pad2(month)}-01`,
    to: `${ys}-${pad2(month)}-${pad2(last)}`,
  };
}

import { enumerateOccurrences } from "@/shared/model/finance/scheduleEngine";
import { todayLocalYmd } from "@/shared/model/finance/scheduleTime";
import type { ScheduleRule } from "@/shared/model/finance/types";

function addYearsYmd(ymd: string, years: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y + years, m - 1, d);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/**
 * 下一個 ≥ fromDate 的發生日（與引擎 enumerate 同一套規則）。
 * 已結束／無後續 → null。
 */
export function nextOccurrence(
  rule: ScheduleRule,
  fromDate?: string,
): string | null {
  if (rule.is_deleted === 1) return null;
  const from = fromDate || todayLocalYmd();
  if (rule.endDate && rule.endDate < from) return null;

  const horizon = addYearsYmd(from, 5);
  const to = rule.endDate && rule.endDate < horizon ? rule.endDate : horizon;
  const dates = enumerateOccurrences(rule, from, to);
  return dates[0] ?? null;
}

import { monthDateRange } from "@/shared/lib/monthCalendar";
import { enumerateOccurrences } from "@/shared/model/finance/scheduleEngine";
import type { ScheduleKind, ScheduleRule } from "@/shared/model/finance/types";

export type ScheduleOccurrenceItem = {
  ruleId: string;
  name: string;
  kind: ScheduleKind;
  amount: number;
  currency: string;
};

function isCalendarScheduleRule(rule: ScheduleRule): boolean {
  if (rule.is_deleted === 1) return false;
  if (rule.is_paused === 1) return false;
  if (rule.rule_model !== "v2") return false;
  return true;
}

/** 選定月內 v2 未暫停規則的發生日分桶 */
export function groupScheduleOccurrencesByDate(
  rules: ScheduleRule[],
  yearMonth: string,
): Map<string, ScheduleOccurrenceItem[]> {
  const range = monthDateRange(yearMonth);
  const map = new Map<string, ScheduleOccurrenceItem[]>();
  if (!range) return map;

  for (const rule of rules) {
    if (!isCalendarScheduleRule(rule)) continue;
    const dates = enumerateOccurrences(rule, range.from, range.to);
    const item: ScheduleOccurrenceItem = {
      ruleId: rule.id,
      name: rule.name,
      kind: rule.kind,
      amount: rule.amount,
      currency: rule.currency,
    };
    for (const date of dates) {
      const list = map.get(date);
      if (list) list.push(item);
      else map.set(date, [item]);
    }
  }

  for (const list of map.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name, "zh-Hant"));
  }
  return map;
}

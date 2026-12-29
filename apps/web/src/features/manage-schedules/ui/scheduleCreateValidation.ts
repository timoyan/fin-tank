import type { ScheduleFrequency, ScheduleKind } from "@/entities/schedule";
import { i18n } from "@/shared/i18n";

export type ScheduleCreateValidationInput = {
  name: string;
  amount: string;
  sourceTankId: string;
  destTankId: string;
  kind: ScheduleKind;
  categoryId: string;
  instrumentId: string;
  investSourceOk: boolean;
  frequency: ScheduleFrequency;
  interval: string;
  intervalYears: string;
  intervalMonths: string;
  intervalWeeks: string;
  intervalDays: string;
  dayOfMonth: string;
  weekday: string;
  monthOfYear: string;
  startDate: string;
};

export function validateScheduleCreateStep(
  step: number,
  input: ScheduleCreateValidationInput,
): string | null {
  const t = (key: string) => i18n.t(key, { ns: "schedules" });
  if (step === 1) {
    if (!input.name.trim()) return t("validation.nameRequired");
    return null;
  }
  if (step === 2) {
    const numAmount = Number.parseFloat(input.amount);
    if (Number.isNaN(numAmount) || numAmount === 0)
      return t("validation.invalidAmount");
    if (!input.sourceTankId) return t("validation.accountRequired");
    if (input.kind === "cash" && !input.categoryId)
      return t("validation.categoryRequired");
    if (input.kind === "transfer") {
      if (!input.destTankId || input.destTankId === input.sourceTankId)
        return t("validation.destDifferentRequired");
    }
    if (input.kind === "invest_buy") {
      if (!input.instrumentId) return t("validation.instrumentRequired");
      if (!input.investSourceOk) {
        return t("validation.investAccountRequired");
      }
    }
    return null;
  }
  if (step === 3) {
    const numInterval = Number.parseInt(input.interval, 10);
    const numYears = Number.parseInt(input.intervalYears, 10);
    const numMonths = Number.parseInt(input.intervalMonths, 10);
    const numWeeks = Number.parseInt(input.intervalWeeks, 10);
    const numCustomDays = Number.parseInt(input.intervalDays, 10);
    const numDay = Number.parseInt(input.dayOfMonth, 10);
    const numWeekday = Number.parseInt(input.weekday, 10);
    const numMonth = Number.parseInt(input.monthOfYear, 10);
    if (input.frequency !== "custom") {
      if (Number.isNaN(numInterval) || numInterval < 1)
        return t("validation.positiveInterval");
    } else if (
      Number.isNaN(numYears) ||
      Number.isNaN(numMonths) ||
      Number.isNaN(numWeeks) ||
      Number.isNaN(numCustomDays) ||
      numYears < 0 ||
      numMonths < 0 ||
      numWeeks < 0 ||
      numCustomDays < 0 ||
      (numYears === 0 &&
        numMonths === 0 &&
        numWeeks === 0 &&
        numCustomDays === 0)
    ) {
      return t("validation.customIntervalRequired");
    }
    if (input.frequency === "weekly") {
      if (Number.isNaN(numWeekday) || numWeekday < 0 || numWeekday > 6)
        return t("validation.weekdayRequired");
    }
    if (input.frequency === "yearly") {
      if (Number.isNaN(numMonth) || numMonth < 1 || numMonth > 12)
        return t("validation.monthRequired");
      if (Number.isNaN(numDay) || numDay < 1 || numDay > 31)
        return t("validation.dayRange");
    }
    if (input.frequency === "monthly") {
      if (Number.isNaN(numDay) || numDay < 1 || numDay > 31)
        return t("validation.dayRange");
    }
    return null;
  }
  if (step === 4 && !input.startDate) return t("validation.startDateRequired");
  return null;
}

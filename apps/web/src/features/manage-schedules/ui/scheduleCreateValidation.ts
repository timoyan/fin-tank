import type { ScheduleFrequency, ScheduleKind } from "@/entities/schedule";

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
  if (step === 1) {
    if (!input.name.trim()) return "請填寫名稱";
    return null;
  }
  if (step === 2) {
    const numAmount = Number.parseFloat(input.amount);
    if (Number.isNaN(numAmount) || numAmount === 0) return "請填寫有效金額";
    if (!input.sourceTankId) return "請選擇帳戶";
    if (input.kind === "cash" && !input.categoryId) return "收支排程需選擇科目";
    if (input.kind === "transfer") {
      if (!input.destTankId || input.destTankId === input.sourceTankId)
        return "請選擇不同的轉入帳戶";
    }
    if (input.kind === "invest_buy") {
      if (!input.instrumentId) return "請選擇投資標的";
      if (!input.investSourceOk) {
        return "請選擇可投資的出入金帳戶";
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
      if (Number.isNaN(numInterval) || numInterval < 1) return "間隔須為正整數";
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
      return "自訂週期請填年／月／週／日（至少一項大於 0）";
    }
    if (input.frequency === "weekly") {
      if (Number.isNaN(numWeekday) || numWeekday < 0 || numWeekday > 6)
        return "請選擇星期";
    }
    if (input.frequency === "yearly") {
      if (Number.isNaN(numMonth) || numMonth < 1 || numMonth > 12)
        return "請選擇月份";
      if (Number.isNaN(numDay) || numDay < 1 || numDay > 31)
        return "執行日須為 1–31";
    }
    if (input.frequency === "monthly") {
      if (Number.isNaN(numDay) || numDay < 1 || numDay > 31)
        return "執行日須為 1–31";
    }
    return null;
  }
  if (step === 4 && !input.startDate) return "請設定開始日";
  return null;
}

import type { ScheduleFrequency, ScheduleKind } from "@/entities/schedule";

export const KIND_LABEL: Record<ScheduleKind, string> = {
  cash: "收支",
  transfer: "轉帳",
  invest_buy: "投資",
};

export const FREQ_LABEL: Record<ScheduleFrequency, string> = {
  daily: "每日",
  weekly: "每週",
  monthly: "每月",
  yearly: "每年",
  custom: "自訂年月日",
};

export const WEEKDAY_LABEL = ["日", "一", "二", "三", "四", "五", "六"];

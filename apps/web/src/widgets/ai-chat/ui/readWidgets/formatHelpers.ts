import type { CSSProperties } from "react";
import {
  formatCurrency,
  formatMonth,
  formatNumber,
} from "@/shared/i18n/format";

export const tabular: CSSProperties = {
  fontVariantNumeric: "tabular-nums",
  whiteSpace: "nowrap",
};

export const ellipsisLabel: CSSProperties = {
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

export function formatTwdAmount(value: number): string {
  return formatCurrency(value, "TWD", { maximumFractionDigits: 0 });
}

export function formatPct(value: number): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${formatNumber(value, { maximumFractionDigits: 1 })}%`;
}

export function formatMonthLabel(yearMonth: string): string {
  return formatMonth(yearMonth);
}

export function tankDisplayName(name: string, bankName: string | null): string {
  if (bankName?.trim()) return `${bankName.trim()} · ${name}`;
  return name;
}

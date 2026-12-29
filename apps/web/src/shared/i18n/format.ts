import type { SupportedLocale } from "./config";
import { getActiveLocale } from "./i18n";

function resolveLocale(locale?: SupportedLocale): SupportedLocale {
  return locale ?? getActiveLocale();
}

function toDate(value: Date | number | string): Date {
  return value instanceof Date ? value : new Date(value);
}

export function formatNumber(
  value: number,
  options?: Intl.NumberFormatOptions,
  locale?: SupportedLocale,
): string {
  return new Intl.NumberFormat(resolveLocale(locale), options).format(value);
}

export function formatCurrency(
  value: number,
  currency: string,
  options?: Intl.NumberFormatOptions,
  locale?: SupportedLocale,
): string {
  return new Intl.NumberFormat(resolveLocale(locale), {
    style: "currency",
    currency,
    ...options,
  }).format(value);
}

export function formatDate(
  value: Date | number | string,
  options?: Intl.DateTimeFormatOptions,
  locale?: SupportedLocale,
): string {
  const d = toDate(value);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(resolveLocale(locale), options).format(d);
}

export function formatDateTime(
  value: Date | number | string,
  options?: Intl.DateTimeFormatOptions,
  locale?: SupportedLocale,
): string {
  const d = toDate(value);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(
    resolveLocale(locale),
    options ?? {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    },
  ).format(d);
}

export function formatMonth(
  yearMonth: string,
  locale?: SupportedLocale,
): string {
  const match = /^(\d{4})-(\d{2})$/.exec(yearMonth.trim());
  if (!match) return yearMonth;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return yearMonth;
  const d = new Date(Date.UTC(year, month - 1, 1));
  return new Intl.DateTimeFormat(resolveLocale(locale), {
    year: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(d);
}

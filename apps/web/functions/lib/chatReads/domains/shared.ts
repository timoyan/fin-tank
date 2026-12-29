/** Shared numeric and exchange-rate helpers for chat read domain aggregators. */
import currency from "currency.js";
import type { ExchangeRatesMap } from "#fn/mcp/projections";

export function roundMoney(value: number): number {
  return Number.isFinite(value) ? currency(value).value : 0;
}

export function roundPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function roundOneDecimal(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

export function numOr(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function isMissingRate(ccy: string, rates: ExchangeRatesMap): boolean {
  if (!ccy || ccy === "TWD") return false;
  const r = rates[ccy];
  return typeof r !== "number" || !Number.isFinite(r) || r <= 0;
}

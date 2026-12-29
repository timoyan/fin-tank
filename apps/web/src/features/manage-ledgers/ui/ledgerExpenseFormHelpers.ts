import type React from "react";
import { toTWD } from "@/shared/model/finance/projections";

export { todayLocalYmd } from "@/shared/model/finance/scheduleTime";

export const inputStyle: React.CSSProperties = {
  padding: "8px",
  borderRadius: "6px",
  border: "1px solid var(--ft-glass-border)",
  background: "var(--ft-overlay-scrim)",
  color: "var(--ft-text)",
  width: "100%",
  boxSizing: "border-box",
};

export function formatTwd(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

/** Pure FX → TWD helper (module scope so effects don't depend on a per-render closure). */
export function convertForeignToTwd(
  foreignAmt: number,
  ccy: string,
  ratesMap: Record<string, number>,
): number | null {
  if (!Number.isFinite(foreignAmt) || foreignAmt === 0) return null;
  if (ccy === "TWD") return Math.abs(foreignAmt);
  const rate = ratesMap[ccy];
  if (!rate || rate === 0) return null;
  return toTWD(Math.abs(foreignAmt), ccy, ratesMap);
}

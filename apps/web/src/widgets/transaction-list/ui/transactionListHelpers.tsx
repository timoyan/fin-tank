import type React from "react";
import { todayLocalYmd } from "@/shared/model/finance/scheduleTime";
import type { Transaction } from "@/shared/model/finance/types";
import { DateField } from "@/shared/ui/DateField";

/** Store + remote list lookup for cash edit／`?tx=` deep link (FR-005). */
export function findEditableCashTx(
  txId: string,
  transactions: Transaction[],
  remoteTxs: Transaction[] | null,
): Transaction | undefined {
  const match = (t: Transaction) =>
    t.id === txId && t.is_deleted !== 1 && (t.kind ?? "cash") === "cash";
  return transactions.find(match) || remoteTxs?.find(match);
}

/** Former mock-data checking account; must not be hardcoded as the form default. */
export const LEGACY_DEMO_FUNDING_ID = "checking_cathay";

export function defaultFundingIdForCurrency(
  locations: { id: string; is_deleted?: number; currency?: string }[],
  currency: string,
): string {
  const code = (currency || "TWD").toUpperCase();
  const match = locations.find(
    (t) => t.is_deleted !== 1 && (t.currency || "TWD").toUpperCase() === code,
  );
  return match?.id || "";
}

export { todayLocalYmd };

/** Local calendar month bounds for the transaction list date filters. */
export function currentMonthFilterRange(today = todayLocalYmd()): {
  from: string;
  to: string;
} {
  const parts = today.split("-");
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  if (!y || !m) {
    return { from: today, to: today };
  }
  const mm = String(m).padStart(2, "0");
  const lastDay = new Date(y, m, 0).getDate();
  return {
    from: `${y}-${mm}-01`,
    to: `${y}-${mm}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function monthKeyFromDate(ymd: string): string {
  // 2026-07-17 → 2026.07（報表／抽屜相容）
  const [y, m] = ymd.split("-");
  return `${y}.${m}`;
}

/** 篩選用日期：共用 DateField（en-CA + date-field） */
export function FilterDateField({
  id,
  value,
  onChange,
  "aria-label": ariaLabel,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  "aria-label": string;
}) {
  return (
    <DateField
      id={id}
      value={value}
      onChange={onChange}
      aria-label={ariaLabel}
    />
  );
}

/** 記帳時鎖定匯率：TWD=1；外幣取全域 rates */
export function lockExchangeRate(
  currency: string,
  rates: Record<string, number>,
): number {
  if (currency === "TWD") return 1.0;
  const rate = rates[currency];
  return rate && rate !== 0 ? rate : 1.0;
}

export const btnBase: React.CSSProperties = {
  padding: "6px 12px",
  borderRadius: "6px",
  cursor: "pointer",
  fontSize: "0.8rem",
  fontWeight: 500,
};

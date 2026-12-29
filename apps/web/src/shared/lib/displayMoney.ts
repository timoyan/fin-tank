import { currencySymbol, formatMoney } from "@/shared/lib/formatMoney";

export const AMOUNTS_VISIBLE_KEY = "fin_tank_amounts_visible";

export function readAmountsVisible(): boolean {
  try {
    const v = localStorage.getItem(AMOUNTS_VISIBLE_KEY);
    if (v === null) return true;
    return v !== "0" && v !== "false";
  } catch {
    return true;
  }
}

/** Show formatted money or a privacy mask (currency symbol + dots). */
export function displayMoney(
  amountsVisible: boolean,
  amount: number,
  code: string | null | undefined,
  opts?: { signed?: boolean; decimals?: boolean },
): string {
  if (amountsVisible) return formatMoney(amount, code, opts);
  return `${currencySymbol(code)} •••••`;
}

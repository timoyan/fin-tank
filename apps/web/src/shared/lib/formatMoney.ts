/** Display helpers for tank / transaction money amounts. */

const CURRENCY_SYMBOL: Record<string, string> = {
  TWD: "NT$",
  USD: "US$",
  JPY: "JP¥",
  EUR: "€",
  CNY: "CN¥",
  HKD: "HK$",
  GBP: "£",
  AUD: "A$",
  SGD: "S$",
  CAD: "CA$",
};

export function currencySymbol(code: string | null | undefined): string {
  const c = (code || "TWD").toUpperCase();
  return CURRENCY_SYMBOL[c] || `${c} `;
}

export function currencyCode(code: string | null | undefined): string {
  return (code || "TWD").toUpperCase();
}

/**
 * Canonical money display: symbol, space, then signed number.
 * e.g. `NT$ 1,234` / `NT$ -959` / `US$ 12.5`；`signed: true` 時正數加 `+` → `NT$ +100`
 *
 * `decimals: true`：投資標的「市價／淨值」用——TWD／JPY 也不強制取整，如實呈現小數
 * （最多 6 位、尾隨 0 省略），例如 `NT$ 628.49`。
 */
export function formatMoney(
  amount: number,
  code: string | null | undefined,
  opts?: { signed?: boolean; compact?: boolean; decimals?: boolean },
): string {
  const n = Number(amount);
  const safe = Number.isFinite(n) ? n : 0;
  const c = currencyCode(code);
  const symbol = currencySymbol(c);
  const abs = Math.abs(safe);
  const formatted =
    !opts?.decimals && (c === "TWD" || c === "JPY")
      ? Math.round(abs).toLocaleString("zh-TW")
      : abs.toLocaleString("zh-TW", {
          minimumFractionDigits: 0,
          maximumFractionDigits: opts?.decimals ? 6 : 2,
        });
  const sign = opts?.signed
    ? safe > 0
      ? "+"
      : safe < 0
        ? "-"
        : ""
    : safe < 0
      ? "-"
      : "";
  return `${symbol} ${sign}${formatted}`;
}

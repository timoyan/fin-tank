/** 投信投顧公會基金代號（或統編／受益憑證代號）：trim → upper。 */
export function normalizeSitcaFundCode(code: string): string {
  return code.trim().toUpperCase();
}

/** 投信投顧公會基金代號格式：3–16 碼英數字。 */
export const SITCA_FUND_CODE_RE = /^[A-Z0-9]{3,16}$/;

export function isValidSitcaFundCode(code: string): boolean {
  return SITCA_FUND_CODE_RE.test(normalizeSitcaFundCode(code));
}

/** 集保結算所境外基金 ISIN／代碼：trim → upper。 */
export function normalizeTdccFundCode(code: string): string {
  return code.trim().toUpperCase();
}

/** 集保結算所境外基金 ISIN／代碼格式：3–16 碼英數字。 */
export const TDCC_FUND_CODE_RE = /^[A-Z0-9]{3,16}$/;

export function isValidTdccFundCode(code: string): boolean {
  return TDCC_FUND_CODE_RE.test(normalizeTdccFundCode(code));
}

/** 台股／ETF 代號：trim → upper → 去尾端 .TW／.TWO。 */
export function normalizeTwStockCode(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/\.(TW|TWO)$/i, "");
}

/** 台股／ETF 代號格式：4–6 碼數字或數字開頭英數字（如 2330、0050、00679B、2881A）。 */
export const TW_STOCK_CODE_RE = /^[0-9][A-Z0-9]{3,5}$/;

export function isValidTwStockCode(code: string): boolean {
  return TW_STOCK_CODE_RE.test(normalizeTwStockCode(code));
}

/** 美股／美股 ETF 代號：trim → upper → 去尾端 .US → `-` 轉 `.`（如 BRK-B → BRK.B）。 */
export function normalizeUsStockCode(code: string): string {
  return code.trim().toUpperCase().replace(/\.US$/i, "").replace(/-/g, ".");
}

/** 美股／美股 ETF 代號格式（如 AAPL、VOO、BRK.B）。 */
export const US_STOCK_CODE_RE = /^[A-Z][A-Z0-9]{0,5}(?:\.[A-Z0-9]{1,4})?$/;

export function isValidUsStockCode(code: string): boolean {
  return US_STOCK_CODE_RE.test(normalizeUsStockCode(code));
}

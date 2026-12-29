import type { FundNavResult } from "@/shared/api/fundNav";
import {
  isValidSitcaFundCode,
  isValidTdccFundCode,
  isValidTwStockCode,
  isValidUsStockCode,
  normalizeSitcaFundCode,
  normalizeTdccFundCode,
  normalizeTwStockCode,
  normalizeUsStockCode,
} from "@/shared/model/finance/fundNavSource";
import type { Instrument } from "@/shared/model/finance/types";

export type PriceDataSourceProvider =
  "sitca_fund" | "tdcc_fund" | "tw_stock" | "us_stock";

/** 是否為官方基金淨值供應商（投信投顧公會／集保結算所）。 */
export function isFundPriceProvider(
  provider: string | null | undefined,
): provider is "sitca_fund" | "tdcc_fund" {
  return provider === "sitca_fund" || provider === "tdcc_fund";
}

/** 是否為股票／ETF 收盤價供應商（非基金淨值）。 */
export function isStockPriceProvider(
  provider: string | null | undefined,
): boolean {
  return provider === "tw_stock" || provider === "us_stock";
}

/** FR-001／VR-01：只有基金（`asset_class === "fund"`）可以連結淨值資料來源。 */
export function isFundLinkable(
  instrument: Pick<Instrument, "asset_class">,
): boolean {
  return instrument.asset_class === "fund";
}

/** 依標的類別與幣別回傳所有允許的官方價格資料來源。 */
export function allowedDataSourceProvidersForInstrument(
  instrument: Pick<Instrument, "asset_class" | "currency">,
): PriceDataSourceProvider[] {
  if (instrument.asset_class === "fund") {
    return ["sitca_fund", "tdcc_fund"];
  }
  if (instrument.asset_class === "stock" || instrument.asset_class === "etf") {
    if (instrument.currency === "TWD") return ["tw_stock"];
    if (instrument.currency === "USD") return ["us_stock"];
  }
  return [];
}

/** 檢查某供應商是否可用於指定投資標的。 */
export function isAllowedDataSourceProviderForInstrument(
  instrument: Pick<Instrument, "asset_class" | "currency">,
  provider: string | null | undefined,
): provider is PriceDataSourceProvider {
  if (!provider) return false;
  return allowedDataSourceProvidersForInstrument(instrument).includes(
    provider as PriceDataSourceProvider,
  );
}

/** 依標的類別與幣別回傳預設的官方價格資料來源，否則為 null。 */
export function defaultDataSourceProviderForInstrument(
  instrument: Pick<Instrument, "asset_class" | "currency">,
): PriceDataSourceProvider | null {
  if (instrument.asset_class === "fund") {
    return instrument.currency === "USD" ? "tdcc_fund" : "sitca_fund";
  }
  if (instrument.asset_class === "stock" || instrument.asset_class === "etf") {
    if (instrument.currency === "TWD") return "tw_stock";
    if (instrument.currency === "USD") return "us_stock";
  }
  return null;
}

export function isInstrumentPriceSyncable(
  instrument: Pick<Instrument, "asset_class" | "currency">,
): boolean {
  return allowedDataSourceProvidersForInstrument(instrument).length > 0;
}

export function normalizeDataSourceCode(
  provider: string,
  code: string,
): string {
  if (provider === "tw_stock") return normalizeTwStockCode(code);
  if (provider === "us_stock") return normalizeUsStockCode(code);
  if (provider === "tdcc_fund") return normalizeTdccFundCode(code);
  return normalizeSitcaFundCode(code);
}

export function isValidDataSourceCode(provider: string, code: string): boolean {
  if (provider === "tw_stock") return isValidTwStockCode(code);
  if (provider === "us_stock") return isValidUsStockCode(code);
  if (provider === "sitca_fund") return isValidSitcaFundCode(code);
  if (provider === "tdcc_fund") return isValidTdccFundCode(code);
  return false;
}

/** 官方基金資料來源代碼格式檢查。 */
export function isValidFundDataSourceCode(code: string): boolean {
  return isValidSitcaFundCode(code);
}

export type ValidateFundNavResultOk = {
  ok: true;
  price: number;
  asOfDate: string;
};

export type ValidateFundNavResultFail = {
  ok: false;
  reason: string;
};

/**
 * VR-05／Clarifications Q2：只有當來源回傳的幣別與 `instrument.currency` 相符時，
 * 才允許把同步結果寫入。幣別不符或上游回傳失敗一律視為整次同步失敗。
 */
export function validateFundNavResult(
  instrument: Pick<Instrument, "currency">,
  result: FundNavResult,
): ValidateFundNavResultOk | ValidateFundNavResultFail {
  if (!result.ok) {
    return { ok: false, reason: result.error };
  }
  if (result.currency !== instrument.currency) {
    return {
      ok: false,
      reason: `幣別不符：來源為 ${result.currency}，標的為 ${instrument.currency}`,
    };
  }
  return { ok: true, price: result.price, asOfDate: result.asOfDate };
}

const PROVIDER_LABELS: Record<string, string> = {
  sitca_fund: "投信投顧公會（境內基金）",
  tdcc_fund: "集保結算所（境外基金）",
  tw_stock: "台灣證交所／櫃買",
  us_stock: "Finnhub（美股）",
};

/** 供應商代碼 → 中文顯示名稱；`null`／未知供應商回傳空字串。 */
export function formatFundDataSourceProviderLabel(
  provider: string | null | undefined,
): string {
  if (!provider) return "";
  return PROVIDER_LABELS[provider] || "";
}

const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * data-model.md VR-07／FR-013：判斷淨值是否需要在投資頁面開啟／切換時自動嘗試同步。
 * `null`（從未成功同步過）一律視為過期；否則以該日期在 Asia/Taipei（UTC+8）
 * 「當天 00:00」對應的時間戳為基準，超過 24 小時視為過期。
 */
export function isFundNavStale(
  lastSyncedNavDate: string | null,
  nowMs: number,
): boolean {
  if (lastSyncedNavDate === null) return true;
  const [y, m, d] = lastSyncedNavDate.split("-").map(Number);
  if (!y || !m || !d) return true;
  // Asia/Taipei 00:00 的 UTC 時間戳 = UTC 00:00 - 8 小時
  const taipeiMidnightUtcMs = Date.UTC(y, m - 1, d) - TAIPEI_OFFSET_MS;
  return nowMs - taipeiMidnightUtcMs > ONE_DAY_MS;
}

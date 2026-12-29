import { api } from "@/shared/api/apiClient";
import { normalizeDataSourceCode } from "@/shared/model/finance/fundNavSync";

export type FundNavResult =
  | {
      ok: true;
      provider: string;
      code: string;
      price: number;
      currency: "TWD" | "USD";
      asOfDate: string;
      fundName?: string;
    }
  | {
      ok: false;
      provider: string;
      code: string;
      error: string;
    };

export type FundSearchItem = {
  code: string;
  name: string;
  currency: "TWD" | "USD";
  price: number;
  asOfDate: string;
};

export type FundSearchResult =
  | {
      ok: true;
      provider: "sitca_fund" | "tdcc_fund";
      results: FundSearchItem[];
    }
  | {
      ok: false;
      provider: "sitca_fund" | "tdcc_fund";
      error: string;
    };

const FETCH_TIMEOUT_MS = 12_000;
const SEARCH_TIMEOUT_MS = 20_000;

/**
 * Server-proxied official fund catalog search (`GET /api/fund-search`).
 * Never throws.
 */
export async function searchOfficialFunds(
  provider: "sitca_fund" | "tdcc_fund",
  q: string,
  currency?: "TWD" | "USD",
): Promise<FundSearchResult> {
  const query = q.trim();
  if (!query) {
    return { ok: false, provider, error: "請輸入搜尋關鍵字" };
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);
  try {
    const searchParams: Record<string, string> = { provider, q: query };
    if (currency) searchParams.currency = currency;
    const res = await api
      .get("fund-search", {
        searchParams,
        signal: controller.signal,
        timeout: false,
      })
      .json<FundSearchResult>();
    return res;
  } catch (err) {
    const message =
      err instanceof Error &&
      (err.name === "AbortError" || err.name === "TimeoutError")
        ? "搜尋逾時，請稍後再試"
        : "搜尋失敗，請稍後再試";
    return { ok: false, provider, error: message };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Server-proxied NAV / closing-price fetch (`GET /api/fund-nav`).
 * Never throws.
 */
export async function fetchFundNav(
  provider: string,
  code: string,
): Promise<FundNavResult> {
  const normalizedCode = normalizeDataSourceCode(provider, code);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await api
      .get("fund-nav", {
        searchParams: { provider, code: normalizedCode },
        signal: controller.signal,
        timeout: false,
      })
      .json<FundNavResult>();
    return res;
  } catch (err) {
    const message =
      err instanceof Error &&
      (err.name === "AbortError" || err.name === "TimeoutError")
        ? "同步逾時，請稍後再試"
        : "同步失敗，請稍後再試";
    return { ok: false, provider, code: normalizedCode, error: message };
  } finally {
    clearTimeout(timeoutId);
  }
}

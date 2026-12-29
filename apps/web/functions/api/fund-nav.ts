import { requireSessionCapability } from "#fn/authz";
import {
  fetchOfficialFundNavSingleFlight,
  isValidSitcaFundCode,
  isValidTdccFundCode,
  normalizeSitcaFundCode,
  normalizeTdccFundCode,
  todayTaipeiDate,
} from "#fn/officialFundNav";
import {
  fetchTwStockQuoteSingleFlight,
  isValidTwStockCode,
  normalizeTwStockCode,
  twStockCacheBucket,
} from "#fn/twStockQuote";
import {
  fetchUsStockQuoteSingleFlight,
  isValidUsStockCode,
  normalizeUsStockCode,
  usStockCacheBucket,
} from "#fn/usStockQuote";

interface Env {
  DB: D1Database;
  FINNHUB_API_KEY?: string;
}

const SUPPORTED_PROVIDERS = new Set([
  "sitca_fund",
  "tdcc_fund",
  "tw_stock",
  "us_stock",
]);

type MarketCacheRow = {
  provider: string;
  code: string;
  price: number;
  as_of_date: string;
  currency: string;
  name: string | null;
  fetched_on: string;
  updated_at: number;
};

function jsonResponse(body: unknown, headers?: HeadersInit): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      ...(headers || {}),
    },
  });
}

function badRequest(message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status: 400,
    headers: { "Content-Type": "application/json" },
  });
}

type MarketQuote = {
  code: string;
  price: number;
  currency: "TWD" | "USD";
  asOfDate: string;
  name?: string;
};

async function upsertMarketCache(
  db: D1Database,
  provider: string,
  quote: MarketQuote,
  fetchedOn: string,
  now: number,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO market_price_cache
        (provider, code, price, as_of_date, currency, name, fetched_on, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(provider, code) DO UPDATE SET
         price = excluded.price,
         as_of_date = excluded.as_of_date,
         currency = excluded.currency,
         name = excluded.name,
         fetched_on = excluded.fetched_on,
         updated_at = excluded.updated_at`,
    )
    .bind(
      provider,
      quote.code,
      quote.price,
      quote.asOfDate,
      quote.currency,
      quote.name ?? null,
      fetchedOn,
      now,
    )
    .run();
}

async function handleMarketQuote(
  db: D1Database,
  opts: {
    provider: "sitca_fund" | "tdcc_fund" | "tw_stock" | "us_stock";
    rawCode: string;
    normalizeCode: (raw: string) => string;
    isValidCode: (code: string) => boolean;
    invalidCodeMessage: string;
    cacheBucket: string;
    fetchQuote: (code: string) => Promise<MarketQuote>;
    fallbackErrorMessage: string;
    now: number;
  },
): Promise<Response> {
  const code = opts.normalizeCode(opts.rawCode);
  if (!opts.isValidCode(code)) {
    return badRequest(opts.invalidCodeMessage);
  }

  const cached = await db
    .prepare(
      `SELECT provider, code, price, as_of_date, currency, name, fetched_on, updated_at
       FROM market_price_cache
       WHERE provider = ? AND code = ?`,
    )
    .bind(opts.provider, code)
    .first<MarketCacheRow>();

  if (cached && cached.fetched_on === opts.cacheBucket) {
    return jsonResponse(
      {
        ok: true,
        provider: opts.provider,
        code,
        price: cached.price,
        currency: cached.currency === "USD" ? "USD" : "TWD",
        asOfDate: cached.as_of_date,
        fundName: cached.name ?? undefined,
      },
      { "X-Cache": "DAY" },
    );
  }

  try {
    const quote = await opts.fetchQuote(code);
    try {
      await upsertMarketCache(
        db,
        opts.provider,
        { ...quote, code },
        opts.cacheBucket,
        opts.now,
      );
    } catch (dbErr) {
      console.warn(
        "market_price_cache upsert failed (likely concurrent):",
        dbErr,
      );
    }
    return jsonResponse(
      {
        ok: true,
        provider: opts.provider,
        code,
        price: quote.price,
        currency: quote.currency,
        asOfDate: quote.asOfDate,
        fundName: quote.name,
      },
      { "X-Cache": "MISS" },
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : opts.fallbackErrorMessage;
    return jsonResponse({
      ok: false,
      provider: opts.provider,
      code,
      error: message,
    });
  }
}

async function handleSitcaFund(
  db: D1Database,
  rawCode: string,
  now: number = Date.now(),
): Promise<Response> {
  return handleMarketQuote(db, {
    provider: "sitca_fund",
    rawCode,
    normalizeCode: normalizeSitcaFundCode,
    isValidCode: isValidSitcaFundCode,
    invalidCodeMessage: "投信公會基金統編／代碼格式錯誤",
    cacheBucket: todayTaipeiDate(now),
    fetchQuote: (code) =>
      fetchOfficialFundNavSingleFlight("sitca_fund", code, fetch, now),
    fallbackErrorMessage: "同步失敗，投信投顧公會目前無法連線或格式已變更",
    now,
  });
}

async function handleTdccFund(
  db: D1Database,
  rawCode: string,
  now: number = Date.now(),
): Promise<Response> {
  return handleMarketQuote(db, {
    provider: "tdcc_fund",
    rawCode,
    normalizeCode: normalizeTdccFundCode,
    isValidCode: isValidTdccFundCode,
    invalidCodeMessage: "境外基金 ISIN／代碼格式錯誤",
    cacheBucket: todayTaipeiDate(now),
    fetchQuote: (code) =>
      fetchOfficialFundNavSingleFlight("tdcc_fund", code, fetch, now),
    fallbackErrorMessage: "同步失敗，集保結算所目前無法連線或格式已變更",
    now,
  });
}

async function handleTwStock(
  db: D1Database,
  rawCode: string,
  now: number = Date.now(),
): Promise<Response> {
  return handleMarketQuote(db, {
    provider: "tw_stock",
    rawCode,
    normalizeCode: normalizeTwStockCode,
    isValidCode: isValidTwStockCode,
    invalidCodeMessage: "台股／ETF 代號格式錯誤",
    cacheBucket: twStockCacheBucket(now),
    fetchQuote: (code) => fetchTwStockQuoteSingleFlight(code, fetch, now),
    fallbackErrorMessage: "同步失敗，交易所目前無法連線或格式已變更",
    now,
  });
}

async function handleUsStock(
  db: D1Database,
  apiKey: string | undefined,
  rawCode: string,
  now: number = Date.now(),
): Promise<Response> {
  return handleMarketQuote(db, {
    provider: "us_stock",
    rawCode,
    normalizeCode: normalizeUsStockCode,
    isValidCode: isValidUsStockCode,
    invalidCodeMessage: "美股／ETF 代號格式錯誤",
    cacheBucket: usStockCacheBucket(now),
    fetchQuote: (code) =>
      fetchUsStockQuoteSingleFlight(code, apiKey, fetch, now),
    fallbackErrorMessage: "同步失敗，美股報價來源目前無法連線",
    now,
  });
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "portfolio.read",
  );
  if (principal instanceof Response) return principal;

  const url = new URL(request.url);
  const provider = (url.searchParams.get("provider") || "").trim();
  const rawCode = url.searchParams.get("code") || "";

  if (!SUPPORTED_PROVIDERS.has(provider)) {
    return badRequest("不支援的資料來源供應商");
  }

  try {
    if (provider === "sitca_fund") {
      return await handleSitcaFund(env.DB, rawCode);
    }
    if (provider === "tdcc_fund") {
      return await handleTdccFund(env.DB, rawCode);
    }
    if (provider === "tw_stock") {
      return await handleTwStock(env.DB, rawCode);
    }
    return await handleUsStock(env.DB, env.FINNHUB_API_KEY, rawCode);
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: errorMessage || "Internal Server Error" }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
};

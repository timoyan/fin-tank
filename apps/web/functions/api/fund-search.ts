import { requireSessionCapability } from "#fn/authz";
import {
  type OfficialFundCurrency,
  type OfficialFundProvider,
  searchOfficialFundCatalog,
} from "#fn/officialFundNav";

interface Env {
  DB: D1Database;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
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
  if (provider !== "sitca_fund" && provider !== "tdcc_fund") {
    return jsonResponse({ error: "不支援的基金搜尋供應商" }, 400);
  }

  const q = (url.searchParams.get("q") || "").trim();
  if (!q) {
    return jsonResponse({ error: "請輸入搜尋關鍵字" }, 400);
  }

  const rawCurrency = (url.searchParams.get("currency") || "")
    .trim()
    .toUpperCase();
  let currency: OfficialFundCurrency | undefined;
  if (rawCurrency) {
    if (rawCurrency !== "TWD" && rawCurrency !== "USD") {
      return jsonResponse({ error: "不支援的幣別篩選" }, 400);
    }
    currency = rawCurrency;
  }

  try {
    const entries = await searchOfficialFundCatalog(
      provider as OfficialFundProvider,
      q,
      currency,
      20,
    );
    return jsonResponse({
      ok: true,
      provider,
      results: entries.map((e) => ({
        code: e.code,
        name: e.name,
        currency: e.currency,
        price: e.price,
        asOfDate: e.asOfDate,
      })),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "搜尋失敗，官方開放資料目前無法連線";
    return jsonResponse({
      ok: false,
      provider,
      error: message,
    });
  }
};

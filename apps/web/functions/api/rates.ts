import { requireSessionCapability } from "#fn/authz";

interface Env {
  DB: D1Database;
}

const DEFAULT_RATES = {
  TWD: 1.0,
  USD: 0.0307, // ~32.5 TWD
  JPY: 4.65, // ~0.215 TWD
  EUR: 0.0285, // ~35.0 TWD
  CAD: 0.0428, // ~23.3 TWD
};

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "personal.read",
  );
  if (principal instanceof Response) return principal;

  try {
    // 1. 嘗試從 D1 讀取快取
    const cacheResult = await env.DB.prepare(
      "SELECT * FROM system_configs WHERE key = ?",
    )
      .bind("exchange_rates")
      .first<{ key: string; value: string; updated_at: number }>();

    const now = Date.now();
    const oneHour = 3600 * 1000; // 1 小時 TTL

    if (cacheResult && now - cacheResult.updated_at < oneHour) {
      // 快取有效，直接回傳
      return new Response(cacheResult.value, {
        headers: {
          "Content-Type": "application/json",
          "X-Cache": "HIT",
        },
      });
    }

    // 2. 快取失效或不存在，調用外部 API
    try {
      const apiResponse = await fetch("https://open.er-api.com/v6/latest/TWD");
      if (!apiResponse.ok) {
        throw new Error("Failed to fetch rates from open.er-api.com");
      }

      const data = (await apiResponse.json()) as {
        result: string;
        rates: Record<string, number>;
      };

      if (data.result !== "success" || !data.rates) {
        throw new Error("Invalid API response format");
      }

      const ratesPayload = {
        rates: data.rates,
        updated_at: now,
      };

      const payloadString = JSON.stringify(ratesPayload);

      // 寫回 D1 快取
      await env.DB.prepare(
        `INSERT INTO system_configs (key, value, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
        .bind("exchange_rates", payloadString, now)
        .run();

      return new Response(payloadString, {
        headers: {
          "Content-Type": "application/json",
          "X-Cache": "MISS",
        },
      });
    } catch {
      // 若 API 呼叫失敗，嘗試降級回傳過期快取
      if (cacheResult) {
        return new Response(cacheResult.value, {
          headers: {
            "Content-Type": "application/json",
            "X-Cache": "STALE-FALLBACK",
          },
        });
      }

      // 若完全無快取，回傳預設匯率
      const fallbackPayload = JSON.stringify({
        rates: DEFAULT_RATES,
        updated_at: now,
      });

      return new Response(fallbackPayload, {
        headers: {
          "Content-Type": "application/json",
          "X-Cache": "DEFAULT-FALLBACK",
        },
      });
    }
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

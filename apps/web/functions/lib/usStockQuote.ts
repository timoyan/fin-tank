export const FINNHUB_QUOTE_URL = "https://finnhub.io/api/v1/quote";

export const US_STOCK_CODE_RE = /^[A-Z][A-Z0-9]{0,5}(?:\.[A-Z0-9]{1,4})?$/;

export type UsStockQuote = {
  code: string;
  price: number;
  currency: "USD";
  asOfDate: string;
  name?: string;
};

/** Normalize US stock/ETF ticker: trim → uppercase → strip .US suffix → `-` to `.`. */
export function normalizeUsStockCode(code: string): string {
  return code.trim().toUpperCase().replace(/\.US$/i, "").replace(/-/g, ".");
}

export function isValidUsStockCode(code: string): boolean {
  return US_STOCK_CODE_RE.test(normalizeUsStockCode(code));
}

const NY_DATE_HOUR_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

const NY_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function extractDateParts(
  formatter: Intl.DateTimeFormat,
  date: Date,
): { year: string; month: string; day: string; hour?: string } | null {
  const parts = formatter.formatToParts(date);
  let year = "";
  let month = "";
  let day = "";
  let hour: string | undefined;
  for (const part of parts) {
    if (part.type === "year") year = part.value;
    else if (part.type === "month") month = part.value;
    else if (part.type === "day") day = part.value;
    else if (part.type === "hour") hour = part.value;
  }
  if (!year || !month || !day) return null;
  return { year, month, day, hour };
}

/**
 * America/New_York cache bucket (DST-aware):
 * - Before 16:00 NY time -> `${YYYY-MM-DD}#pre`
 * - From 16:00 NY time   -> `${YYYY-MM-DD}#post`
 */
export function usStockCacheBucket(nowMs: number = Date.now()): string {
  const parts = extractDateParts(NY_DATE_HOUR_FORMATTER, new Date(nowMs));
  if (!parts || parts.hour === undefined) {
    throw new Error("無法計算美股快取時段");
  }
  const hour24 = Number(parts.hour) % 24;
  const suffix = hour24 < 16 ? "pre" : "post";
  return `${parts.year}-${parts.month}-${parts.day}#${suffix}`;
}

/** Convert Finnhub unix seconds timestamp (`t`) to America/New_York `YYYY-MM-DD`. */
export function formatUsTradeDate(unixSeconds: number): string | null {
  if (
    typeof unixSeconds !== "number" ||
    !Number.isFinite(unixSeconds) ||
    unixSeconds <= 0
  ) {
    return null;
  }
  const d = new Date(unixSeconds * 1000);
  if (Number.isNaN(d.getTime())) return null;
  const parts = extractDateParts(NY_DATE_FORMATTER, d);
  if (!parts) return null;
  return `${parts.year}-${parts.month}-${parts.day}`;
}

type InflightEntry = {
  fetchRef: typeof fetch;
  promise: Promise<UsStockQuote>;
};

const usStockInflight = new Map<string, InflightEntry>();

export function clearUsStockCacheForTests(): void {
  usStockInflight.clear();
}

export async function fetchUsStockQuoteSingleFlight(
  codeRaw: string,
  apiKey: string | undefined,
  fetchImpl: typeof fetch = fetch,
  nowMs: number = Date.now(),
): Promise<UsStockQuote> {
  const code = normalizeUsStockCode(codeRaw);
  if (!US_STOCK_CODE_RE.test(code)) {
    throw new Error("美股／ETF 代號格式錯誤");
  }
  const trimmedKey = apiKey?.trim();
  if (!trimmedKey) {
    throw new Error("尚未設定美股報價金鑰（FINNHUB_API_KEY）");
  }

  const bucket = usStockCacheBucket(nowMs);
  const key = `${bucket}::${code}`;
  const existing = usStockInflight.get(key);
  if (existing && existing.fetchRef === fetchImpl) {
    return existing.promise;
  }

  const promise = (async (): Promise<UsStockQuote> => {
    const url = `${FINNHUB_QUOTE_URL}?symbol=${encodeURIComponent(code)}`;
    const res = await fetchImpl(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "X-Finnhub-Token": trimmedKey,
      },
    });
    if (res.status === 429) {
      throw new Error("美股報價來源請求過於頻繁，請稍後再試");
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error("美股報價金鑰無效或權限不足");
    }
    if (!res.ok) {
      throw new Error(`美股報價連線失敗（HTTP ${res.status}）`);
    }

    let json: unknown;
    try {
      json = await res.json();
    } catch {
      throw new Error("無法解析美股報價回傳資料，格式可能已變更");
    }
    const payload =
      json && typeof json === "object"
        ? (json as { c?: unknown; t?: unknown })
        : null;
    const c = payload?.c;
    const t = payload?.t;
    const asOfDate =
      typeof t === "number" && Number.isFinite(t) && t > 0
        ? formatUsTradeDate(t)
        : null;
    if (typeof c !== "number" || !Number.isFinite(c) || c <= 0 || !asOfDate) {
      throw new Error("查無此美股／ETF 報價（請確認代號是否正確）");
    }

    return {
      code,
      price: c,
      currency: "USD",
      asOfDate,
    };
  })().finally(() => {
    if (usStockInflight.get(key)?.promise === promise) {
      usStockInflight.delete(key);
    }
  });

  usStockInflight.set(key, { fetchRef: fetchImpl, promise });
  return promise;
}

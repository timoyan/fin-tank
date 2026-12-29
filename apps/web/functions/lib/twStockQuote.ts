export const TWSE_OPEN_DATA_CSV_URL =
  "https://www.twse.com.tw/exchangeReport/STOCK_DAY_ALL?response=open_data";
export const TWSE_DAY_ALL_URL =
  "https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL";
export const TPEX_CLOSE_QUOTES_URL =
  "https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes";

export const TW_STOCK_CODE_RE = /^[0-9][A-Z0-9]{3,5}$/;

const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000;

export type TwStockQuote = {
  code: string;
  price: number;
  currency: "TWD";
  asOfDate: string;
  name?: string;
};

export type TwRawQuote = {
  code: string;
  name?: string;
  rawDate?: string;
  rawClose?: unknown;
};

/**
 * Asia/Taipei cache bucket:
 * - Before 15:00 Taipei time -> `${YYYY-MM-DD}#pre`
 * - From 15:00 Taipei time   -> `${YYYY-MM-DD}#post`
 */
export function twStockCacheBucket(nowMs: number = Date.now()): string {
  const taipei = new Date(nowMs + TAIPEI_OFFSET_MS);
  const y = String(taipei.getUTCFullYear()).padStart(4, "0");
  const m = String(taipei.getUTCMonth() + 1).padStart(2, "0");
  const d = String(taipei.getUTCDate()).padStart(2, "0");
  const suffix = taipei.getUTCHours() < 15 ? "pre" : "post";
  return `${y}-${m}-${d}#${suffix}`;
}

export function normalizeTwStockCode(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/\.(TW|TWO)$/i, "");
}

export function isValidTwStockCode(code: string): boolean {
  return TW_STOCK_CODE_RE.test(normalizeTwStockCode(code));
}

function validateCalendarDate(
  year: number,
  month: number,
  day: number,
): string | null {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseRocDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();
  if (!s) return null;

  const greg = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (greg) {
    return validateCalendarDate(
      Number(greg[1]),
      Number(greg[2]),
      Number(greg[3]),
    );
  }

  const rocSlash = s.match(/^(\d{2,3})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (rocSlash) {
    return validateCalendarDate(
      Number(rocSlash[1]) + 1911,
      Number(rocSlash[2]),
      Number(rocSlash[3]),
    );
  }

  const rocCompact = s.match(/^(\d{6,7})$/);
  if (rocCompact) {
    const digits = rocCompact[1];
    const rocYear = Number(digits.slice(0, digits.length - 4));
    const month = Number(digits.slice(-4, -2));
    const day = Number(digits.slice(-2));
    return validateCalendarDate(rocYear + 1911, month, day);
  }

  return null;
}

export function parseTwClosingPrice(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[\s,]/g, "");
  if (!cleaned || /^-+$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseCsvRows(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

export function parseTwseOpenDataCsv(csvText: string): Map<string, TwRawQuote> {
  const map = new Map<string, TwRawQuote>();
  if (!csvText.trim()) return map;

  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return map;

  const header = rows[0].map((col) => col.trim());
  const codeIdx = header.indexOf("證券代號");
  const closeIdx = header.indexOf("收盤價");
  const dateIdx = header.indexOf("日期");
  if (codeIdx === -1 || closeIdx === -1 || dateIdx === -1) {
    return map;
  }

  const nameIdx = header.indexOf("證券名稱");

  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i];
    const rawCode = cols[codeIdx];
    const code =
      typeof rawCode === "string" ? normalizeTwStockCode(rawCode) : "";
    if (!code) continue;

    const rawName = nameIdx >= 0 ? cols[nameIdx]?.trim() : "";
    const rawDate = dateIdx >= 0 ? cols[dateIdx]?.trim() : undefined;
    const rawClose = cols[closeIdx];

    map.set(code, {
      code,
      name: rawName || undefined,
      rawDate: rawDate || undefined,
      rawClose,
    });
  }

  return map;
}

type MarketCacheEntry = {
  bucket: string;
  fetchRef: typeof fetch;
  map: Map<string, TwRawQuote>;
};

type MarketInflightEntry = {
  bucket: string;
  fetchRef: typeof fetch;
  promise: Promise<Map<string, TwRawQuote>>;
};

let twseCache: MarketCacheEntry | null = null;
let twseInflight: MarketInflightEntry | null = null;
let tpexCache: MarketCacheEntry | null = null;
let tpexInflight: MarketInflightEntry | null = null;

export function clearTwStockCacheForTests(): void {
  twseCache = null;
  twseInflight = null;
  tpexCache = null;
  tpexInflight = null;
}

async function fetchJsonArray(
  url: string,
  fetchImpl: typeof fetch,
): Promise<Array<Record<string, unknown>>> {
  const res = await fetchImpl(url, {
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`交易所資料連線失敗（HTTP ${res.status}）`);
  }
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw new Error("無法解析交易所回傳資料，格式可能已變更");
  }
  if (!Array.isArray(json)) {
    throw new Error("無法解析交易所回傳資料，格式可能已變更");
  }
  return json.filter(
    (item): item is Record<string, unknown> =>
      Boolean(item) && typeof item === "object",
  );
}

async function fetchTwseCsvMap(
  fetchImpl: typeof fetch,
): Promise<Map<string, TwRawQuote> | null> {
  try {
    const res = await fetchImpl(TWSE_OPEN_DATA_CSV_URL, {
      method: "GET",
      headers: { Accept: "text/csv, text/plain, */*" },
    });
    if (!res.ok) return null;
    const text = await res.text();
    const map = parseTwseOpenDataCsv(text);
    return map.size > 0 ? map : null;
  } catch {
    return null;
  }
}

export async function fetchTwseMarketMap(
  fetchImpl: typeof fetch = fetch,
  nowMs: number = Date.now(),
): Promise<Map<string, TwRawQuote>> {
  const bucket = twStockCacheBucket(nowMs);
  if (
    twseCache &&
    twseCache.bucket === bucket &&
    twseCache.fetchRef === fetchImpl
  ) {
    return twseCache.map;
  }
  if (
    twseInflight &&
    twseInflight.bucket === bucket &&
    twseInflight.fetchRef === fetchImpl
  ) {
    return twseInflight.promise;
  }

  const promise = (async () => {
    const csvMap = await fetchTwseCsvMap(fetchImpl);
    if (csvMap) {
      twseCache = { bucket, fetchRef: fetchImpl, map: csvMap };
      return csvMap;
    }

    const rows = await fetchJsonArray(TWSE_DAY_ALL_URL, fetchImpl);
    const map = new Map<string, TwRawQuote>();
    for (const row of rows) {
      const code =
        typeof row.Code === "string" ? normalizeTwStockCode(row.Code) : "";
      if (!code) continue;
      const name =
        typeof row.Name === "string" && row.Name.trim()
          ? row.Name.trim()
          : undefined;
      const rawDate = typeof row.Date === "string" ? row.Date : undefined;
      map.set(code, {
        code,
        name,
        rawDate,
        rawClose: row.ClosingPrice,
      });
    }
    if (map.size > 0) {
      twseCache = { bucket, fetchRef: fetchImpl, map };
    }
    return map;
  })().finally(() => {
    if (twseInflight?.promise === promise) {
      twseInflight = null;
    }
  });

  twseInflight = { bucket, fetchRef: fetchImpl, promise };
  return promise;
}

export async function fetchTpexMarketMap(
  fetchImpl: typeof fetch = fetch,
  nowMs: number = Date.now(),
): Promise<Map<string, TwRawQuote>> {
  const bucket = twStockCacheBucket(nowMs);
  if (
    tpexCache &&
    tpexCache.bucket === bucket &&
    tpexCache.fetchRef === fetchImpl
  ) {
    return tpexCache.map;
  }
  if (
    tpexInflight &&
    tpexInflight.bucket === bucket &&
    tpexInflight.fetchRef === fetchImpl
  ) {
    return tpexInflight.promise;
  }

  const promise = (async () => {
    const rows = await fetchJsonArray(TPEX_CLOSE_QUOTES_URL, fetchImpl);
    const map = new Map<string, TwRawQuote>();
    for (const row of rows) {
      const code =
        typeof row.SecuritiesCompanyCode === "string"
          ? normalizeTwStockCode(row.SecuritiesCompanyCode)
          : "";
      if (!code) continue;
      const name =
        typeof row.CompanyName === "string" && row.CompanyName.trim()
          ? row.CompanyName.trim()
          : undefined;
      const rawDate = typeof row.Date === "string" ? row.Date : undefined;
      map.set(code, {
        code,
        name,
        rawDate,
        rawClose: row.Close,
      });
    }
    if (map.size > 0) {
      tpexCache = { bucket, fetchRef: fetchImpl, map };
    }
    return map;
  })().finally(() => {
    if (tpexInflight?.promise === promise) {
      tpexInflight = null;
    }
  });

  tpexInflight = { bucket, fetchRef: fetchImpl, promise };
  return promise;
}

function resolveRawQuote(raw: TwRawQuote): TwStockQuote {
  const price = parseTwClosingPrice(raw.rawClose);
  if (price === null) {
    throw new Error("此標的最近交易日無有效收盤價（可能停牌或無成交）");
  }
  const asOfDate = parseRocDate(raw.rawDate);
  if (!asOfDate) {
    throw new Error("無法解析收盤日期，交易所資料格式可能已變更");
  }
  return {
    code: raw.code,
    price,
    currency: "TWD",
    asOfDate,
    name: raw.name,
  };
}

export async function fetchTwStockQuoteSingleFlight(
  codeRaw: string,
  fetchImpl: typeof fetch = fetch,
  nowMs: number = Date.now(),
): Promise<TwStockQuote> {
  const code = normalizeTwStockCode(codeRaw);
  if (!TW_STOCK_CODE_RE.test(code)) {
    throw new Error("台股／ETF 代號格式錯誤");
  }

  const twseMap = await fetchTwseMarketMap(fetchImpl, nowMs);
  const twseHit = twseMap.get(code);
  if (twseHit) {
    return resolveRawQuote(twseHit);
  }

  const tpexMap = await fetchTpexMarketMap(fetchImpl, nowMs);
  const tpexHit = tpexMap.get(code);
  if (tpexHit) {
    return resolveRawQuote(tpexHit);
  }

  throw new Error("查無此台股／ETF 收盤價（請確認代號是否為上市或上櫃標的）");
}

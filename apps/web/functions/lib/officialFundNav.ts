export type OfficialFundProvider = "sitca_fund" | "tdcc_fund";
export type OfficialFundCurrency = "TWD" | "USD";

export type OfficialFundNavPayload = {
  code: string;
  price: number;
  currency: OfficialFundCurrency;
  asOfDate: string;
  name?: string;
};

export type OfficialFundCatalogEntry = {
  code: string;
  altCodes: string[];
  name: string;
  price: number;
  currency: OfficialFundCurrency;
  asOfDate: string;
};

const SITCA_NAV_CSV_URL = "https://www.sitca.org.tw/MemberK0000/F/03/nav.csv";
const TDCC_NAV_JSON_URL = "https://openapi.tdcc.com.tw/v1/opendata/3-4";

export const OFFICIAL_FUND_CODE_RE = /^[A-Z0-9]{3,16}$/;

/** 投信投顧公會基金代號（或統編／受益憑證代號）：trim → upper。 */
export function normalizeSitcaFundCode(code: string): string {
  return code.trim().toUpperCase();
}

export function isValidSitcaFundCode(code: string): boolean {
  return OFFICIAL_FUND_CODE_RE.test(normalizeSitcaFundCode(code));
}

/** 集保結算所境外基金 ISIN／代碼：trim → upper。 */
export function normalizeTdccFundCode(code: string): string {
  return code.trim().toUpperCase();
}

export function isValidTdccFundCode(code: string): boolean {
  return OFFICIAL_FUND_CODE_RE.test(normalizeTdccFundCode(code));
}

/** Asia/Taipei 日曆日 YYYY-MM-DD。 */
export function todayTaipeiDate(nowMs: number = Date.now()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(nowMs));
}

export function mapCurrencyCode(
  code: string | number | undefined | null,
): OfficialFundCurrency | null {
  if (code === undefined || code === null) return null;
  const s = String(code).trim().toUpperCase();
  if (
    s === "TWD" ||
    s === "NTD" ||
    s === "TW" ||
    s === "新臺幣" ||
    s === "新台幣"
  ) {
    return "TWD";
  }
  if (s === "USD" || s === "US" || s === "美元") {
    return "USD";
  }
  return null;
}

export function normalizeNavDate(
  raw: string | undefined | null,
): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  const compact = trimmed.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compact) return `${compact[1]}-${compact[2]}-${compact[3]}`;
  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const slash = trimmed.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (slash) {
    return `${slash[1]}-${slash[2].padStart(2, "0")}-${slash[3].padStart(2, "0")}`;
  }
  return null;
}

function stripBom(text: string): string {
  return text.startsWith("\uFEFF") ? text.slice(1) : text;
}

/** RFC 4180 CSV parser supporting quoted fields and escaped quotes. */
export function parseCsvRows(csvText: string): string[][] {
  const text = stripBom(csvText);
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

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((c) => c.length > 0)) rows.push(row);
  }

  return rows;
}

export function parseSitcaNavCsv(csvText: string): OfficialFundCatalogEntry[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  const header = rows[0].map((h) => stripBom(h).trim());
  const idxDate = header.indexOf("日期");
  const idxTaxId = header.indexOf("基金統編");
  const idxName = header.indexOf("基金名稱");
  const idxNav = header.indexOf("基金淨值");
  const idxCurrency = header.indexOf("幣別");
  const idxCertCode = header.indexOf("受益憑證代號");

  if (idxDate === -1 || idxNav === -1 || idxCurrency === -1) {
    throw new Error("無法解析投信投顧公會 CSV 欄位，來源格式可能已變更");
  }

  const entries: OfficialFundCatalogEntry[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const currency = mapCurrencyCode(r[idxCurrency]);
    if (!currency) continue;

    const price = Number(
      String(r[idxNav] ?? "")
        .trim()
        .replace(/,/g, ""),
    );
    if (!Number.isFinite(price) || price <= 0) continue;

    const asOfDate = normalizeNavDate(r[idxDate]);
    if (!asOfDate) continue;

    const rawTaxId =
      idxTaxId >= 0 ? normalizeSitcaFundCode(r[idxTaxId] ?? "") : "";
    const rawCertCode =
      idxCertCode >= 0 ? normalizeSitcaFundCode(r[idxCertCode] ?? "") : "";

    // 基金代號僅為各投信內部編號，跨公司會重複碰撞；一律以全球唯一的基金統編為主鍵，受益憑證代號為備援。
    const code = rawTaxId || rawCertCode;
    if (!code) continue;

    const altCodes = rawCertCode && rawCertCode !== code ? [rawCertCode] : [];
    const name = idxName >= 0 ? (r[idxName] ?? "").trim() : code;

    entries.push({
      code,
      altCodes,
      name: name || code,
      price,
      currency,
      asOfDate,
    });
  }

  return entries;
}

function normalizeRecordKeys(
  raw: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    out[stripBom(k).trim()] = v;
  }
  return out;
}

export function parseTdccNavJson(data: unknown): OfficialFundCatalogEntry[] {
  if (!Array.isArray(data)) {
    throw new Error("無法解析集保結算所 JSON 資料，來源格式可能已變更");
  }

  const latestByCode = new Map<string, OfficialFundCatalogEntry>();

  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const row = normalizeRecordKeys(item as Record<string, unknown>);

    const currency = mapCurrencyCode(row["計價幣別"] as string | undefined);
    if (!currency) continue;

    const rawPrice = String(row["基金淨值(金額)"] ?? "")
      .trim()
      .replace(/,/g, "");
    const price = Number(rawPrice);
    if (!Number.isFinite(price) || price <= 0) continue;

    const asOfDate = normalizeNavDate(row["日期"] as string | undefined);
    if (!asOfDate) continue;

    const isin = normalizeTdccFundCode(String(row.ISINCODE ?? ""));
    const fundCode = normalizeTdccFundCode(String(row["基金代碼"] ?? ""));
    const code = isin || fundCode;
    if (!code) continue;

    const existing = latestByCode.get(code);
    if (existing && existing.asOfDate > asOfDate) {
      continue;
    }

    const altCodes = fundCode && fundCode !== code ? [fundCode] : [];
    const name = String(row["基金名稱"] ?? "").trim() || code;

    latestByCode.set(code, {
      code,
      altCodes,
      name,
      price,
      currency,
      asOfDate,
    });
  }

  return Array.from(latestByCode.values());
}

type MemoryCacheEntry = {
  fetchedOn: string;
  entries: OfficialFundCatalogEntry[];
};

const memoryCatalogByProvider = new Map<
  OfficialFundProvider,
  MemoryCacheEntry
>();
const inflightCatalogByProvider = new Map<
  string,
  Promise<OfficialFundCatalogEntry[]>
>();

export function clearOfficialFundCacheForTests(): void {
  memoryCatalogByProvider.clear();
  inflightCatalogByProvider.clear();
}

function getDefaultEdgeCache(): Cache | null {
  if (typeof caches !== "undefined" && "default" in caches) {
    return (caches as unknown as { default: Cache }).default ?? null;
  }
  return null;
}

function edgeCacheRequest(
  provider: OfficialFundProvider,
  fetchedOn: string,
): Request {
  return new Request(
    `https://internal.fin-tank.invalid/official-fund-catalog/v2/${provider}/${fetchedOn}.json`,
  );
}

async function fetchCatalogFromUpstream(
  provider: OfficialFundProvider,
  fetchImpl: typeof fetch,
): Promise<OfficialFundCatalogEntry[]> {
  if (provider === "sitca_fund") {
    const res = await fetchImpl(SITCA_NAV_CSV_URL, {
      headers: { Accept: "text/csv,text/plain,*/*" },
    });
    if (!res.ok) {
      throw new Error(`投信投顧公會來源回應錯誤（HTTP ${res.status}）`);
    }
    const text = await res.text();
    return parseSitcaNavCsv(text);
  }

  const res = await fetchImpl(TDCC_NAV_JSON_URL, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`集保結算所來源回應錯誤（HTTP ${res.status}）`);
  }
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw new Error("無法解析集保結算所 JSON 資料，來源格式可能已變更");
  }
  return parseTdccNavJson(json);
}

async function loadDailyCatalog(
  provider: OfficialFundProvider,
  fetchImpl: typeof fetch = fetch,
  nowMs: number = Date.now(),
): Promise<OfficialFundCatalogEntry[]> {
  const fetchedOn = todayTaipeiDate(nowMs);
  const mem = memoryCatalogByProvider.get(provider);
  if (mem && mem.fetchedOn === fetchedOn) {
    return mem.entries;
  }

  const flightKey = `${provider}:${fetchedOn}`;
  const inflight = inflightCatalogByProvider.get(flightKey);
  if (inflight) return inflight;

  const task = (async () => {
    const edgeCache = getDefaultEdgeCache();
    const cacheReq = edgeCacheRequest(provider, fetchedOn);

    if (edgeCache) {
      try {
        const hit = await edgeCache.match(cacheReq);
        if (hit) {
          const parsed = (await hit.json()) as OfficialFundCatalogEntry[];
          if (Array.isArray(parsed)) {
            memoryCatalogByProvider.set(provider, {
              fetchedOn,
              entries: parsed,
            });
            return parsed;
          }
        }
      } catch (err) {
        console.warn("official fund edge cache read failed:", err);
      }
    }

    const entries = await fetchCatalogFromUpstream(provider, fetchImpl);
    memoryCatalogByProvider.set(provider, { fetchedOn, entries });

    if (edgeCache) {
      try {
        await edgeCache.put(
          cacheReq,
          new Response(JSON.stringify(entries), {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "public, max-age=43200",
            },
          }),
        );
      } catch (err) {
        console.warn("official fund edge cache write failed:", err);
      }
    }

    return entries;
  })().finally(() => {
    inflightCatalogByProvider.delete(flightKey);
  });

  inflightCatalogByProvider.set(flightKey, task);
  return task;
}

export async function fetchOfficialFundNavSingleFlight(
  provider: OfficialFundProvider,
  rawCode: string,
  fetchImpl: typeof fetch = fetch,
  nowMs: number = Date.now(),
): Promise<OfficialFundNavPayload> {
  const isSitca = provider === "sitca_fund";
  const code = isSitca
    ? normalizeSitcaFundCode(rawCode)
    : normalizeTdccFundCode(rawCode);
  const valid = isSitca
    ? isValidSitcaFundCode(code)
    : isValidTdccFundCode(code);

  if (!valid) {
    throw new Error(
      isSitca
        ? "投信公會基金統編／代碼格式錯誤"
        : "境外基金 ISIN／代碼格式錯誤",
    );
  }

  const catalog = await loadDailyCatalog(provider, fetchImpl, nowMs);
  const match = catalog.find(
    (entry) => entry.code === code || entry.altCodes.includes(code),
  );

  if (!match) {
    throw new Error(
      isSitca
        ? `投信投顧公會查無基金統編／代碼「${code}」`
        : `集保結算所查無境外基金「${code}」`,
    );
  }

  return {
    code: match.code,
    price: match.price,
    currency: match.currency,
    asOfDate: match.asOfDate,
    name: match.name,
  };
}

export async function searchOfficialFundCatalog(
  provider: OfficialFundProvider,
  rawQuery: string,
  currency?: OfficialFundCurrency,
  limit = 20,
  fetchImpl: typeof fetch = fetch,
  nowMs: number = Date.now(),
): Promise<OfficialFundCatalogEntry[]> {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  const catalog = await loadDailyCatalog(provider, fetchImpl, nowMs);
  const results: OfficialFundCatalogEntry[] = [];

  for (const entry of catalog) {
    if (currency && entry.currency !== currency) continue;
    const hit =
      entry.name.toLowerCase().includes(q) ||
      entry.code.toLowerCase().includes(q) ||
      entry.altCodes.some((alt) => alt.toLowerCase().includes(q));
    if (hit) {
      results.push(entry);
      if (results.length >= limit) break;
    }
  }

  return results;
}

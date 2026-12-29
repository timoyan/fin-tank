/**
 * Personal CSV export (RFC 4180, UTF-8 BOM, CRLF, formula-injection safe).
 * Reads exclusively from D1 for the authenticated user; zero schema changes.
 */
import {
  type ExchangeRatesMap,
  loadExchangeRates,
  monthDateRange,
  toTwd,
} from "#fn/mcp/projections";
import { yearDateRange } from "#fn/mcp/yearStats";

export type ExportCsvDataset = "transactions" | "investments" | "dividends";
export type ExportCsvPeriod = "month" | "year";

export type ExportCsvParams =
  | { dataset: ExportCsvDataset; period: "year"; year: number; month: null }
  | { dataset: ExportCsvDataset; period: "month"; year: number; month: number };

export type ParseExportCsvParamsResult =
  { ok: true; value: ExportCsvParams } | { ok: false; error: string };

export type ExportCsvResult = {
  csv: string;
  filename: string;
  rowCount: number;
};

const VALID_DATASETS = new Set<string>([
  "transactions",
  "investments",
  "dividends",
]);
const VALID_PERIODS = new Set<string>(["month", "year"]);
const YEAR_RE = /^\d{4}$/;
const MONTH_RE = /^(0?[1-9]|1[0-2])$/;
const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;
const CSV_QUOTE_RE = /[",\r\n]/;

const INVEST_KINDS = new Set<string>(["buy", "sell", "fee", "realized"]);

export const TRANSACTIONS_CSV_HEADERS = [
  "日期",
  "類型",
  "群組",
  "科目",
  "來源帳戶",
  "轉入帳戶",
  "幣別",
  "原幣金額",
  "鎖定匯率",
  "折合台幣",
  "備註",
  "交易ID",
] as const;

export const INVESTMENTS_CSV_HEADERS = [
  "日期",
  "交易類型",
  "標的代號",
  "標的名稱",
  "資產類型",
  "數量",
  "幣別",
  "原幣金額",
  "鎖定匯率",
  "折合台幣",
  "資金帳戶",
  "備註",
  "交易ID",
] as const;

export const DIVIDENDS_CSV_HEADERS = [
  "入帳日期",
  "標的代號",
  "標的名稱",
  "幣別",
  "原幣配息金額",
  "鎖定匯率",
  "折合台幣",
  "領息方式",
  "入帳帳戶",
  "備註",
  "交易ID",
] as const;

/** Neutralize spreadsheet formula injection on text cells only. */
export function sanitizeCsvText(raw: string): string {
  if (FORMULA_TRIGGER_RE.test(raw)) {
    return `'${raw}`;
  }
  return raw;
}

/** Escape a CSV cell according to RFC 4180. */
export function escapeCsvCell(raw: string): string {
  if (CSV_QUOTE_RE.test(raw)) {
    return `"${raw.replaceAll('"', '""')}"`;
  }
  return raw;
}

/** Format a text CSV cell (formula-safe + RFC 4180). */
export function csvTextCell(value: unknown): string {
  if (value == null) return "";
  return escapeCsvCell(sanitizeCsvText(String(value)));
}

/**
 * Format a numeric CSV cell. Keeps negative numbers unprefixed so Excel /
 * Google Sheets can still SUM() outflows.
 */
export function csvNumberCell(value: unknown): string {
  if (value == null || value === "") return "";
  const num = Number(value);
  if (!Number.isFinite(num)) return "";
  return String(Object.is(num, -0) ? 0 : num);
}

/** Serialize headers + rows with UTF-8 BOM and CRLF line endings. */
export function serializeCsv(
  headers: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<string>>,
): string {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(",");
  const bodyLines = rows.map((row) => row.join(","));
  return `\uFEFF${[headerLine, ...bodyLines].join("\r\n")}`;
}

/** Format a funding account label with optional bank prefix. */
export function formatExportFundingLabel(
  bankName: string | null | undefined,
  fundingName: string | null | undefined,
): string {
  const bank = (bankName ?? "").trim();
  const name = (fundingName ?? "").trim();
  if (bank && name) return `${bank} - ${name}`;
  return bank || name;
}

/** Parse and validate query parameters for `GET /api/export/csv`. */
export function parseExportCsvParams(url: URL): ParseExportCsvParamsResult {
  const dataset = url.searchParams.get("dataset")?.trim() ?? "";
  if (!VALID_DATASETS.has(dataset)) {
    return {
      ok: false,
      error: "dataset 須為 transactions、investments 或 dividends",
    };
  }

  const period = url.searchParams.get("period")?.trim() ?? "";
  if (!VALID_PERIODS.has(period)) {
    return {
      ok: false,
      error: "period 須為 month 或 year",
    };
  }

  const yearRaw = url.searchParams.get("year")?.trim() ?? "";
  if (!YEAR_RE.test(yearRaw)) {
    return { ok: false, error: "year 須為 1970–2100 整數" };
  }
  const year = Number.parseInt(yearRaw, 10);
  if (!Number.isInteger(year) || year < 1970 || year > 2100) {
    return { ok: false, error: "year 須為 1970–2100 整數" };
  }

  if (period === "year") {
    return {
      ok: true,
      value: {
        dataset: dataset as ExportCsvDataset,
        period: "year",
        year,
        month: null,
      },
    };
  }

  const monthRaw = url.searchParams.get("month")?.trim() ?? "";
  if (!MONTH_RE.test(monthRaw)) {
    return { ok: false, error: "month 須為 1–12 整數" };
  }
  const month = Number.parseInt(monthRaw, 10);
  return {
    ok: true,
    value: {
      dataset: dataset as ExportCsvDataset,
      period: "month",
      year,
      month,
    },
  };
}

export function resolveExportDateRange(params: ExportCsvParams): {
  start: string;
  end: string;
  scopeTag: string;
} {
  if (params.period === "year") {
    const { start, end } = yearDateRange(params.year);
    return { start, end, scopeTag: String(params.year) };
  }
  const mm = String(params.month).padStart(2, "0");
  const scopeTag = `${params.year}-${mm}`;
  const { start, end } = monthDateRange(scopeTag);
  return { start, end, scopeTag };
}

function normalizeCurrency(
  raw: string | null | undefined,
  fallback?: string | null | undefined,
): string {
  return (raw || fallback || "TWD").trim().toUpperCase() || "TWD";
}

function resolveLockedRate(
  ccy: string,
  lockedRate: number | null | undefined,
  rates: ExchangeRatesMap,
): number | null {
  if (ccy === "TWD") return 1;
  if (
    lockedRate != null &&
    Number.isFinite(lockedRate) &&
    Number(lockedRate) !== 0
  ) {
    return Number(lockedRate);
  }
  const fallback = rates[ccy];
  if (fallback != null && Number.isFinite(fallback) && fallback !== 0) {
    return fallback;
  }
  return null;
}

function compareByDateDescIdDesc(
  a: { date: string; id: string },
  b: { date: string; id: string },
): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  if (a.id !== b.id) return a.id < b.id ? 1 : -1;
  return 0;
}

function formatInstrumentName(
  symbol: string | null | undefined,
  name: string | null | undefined,
): string {
  const trimmedName = (name ?? "").trim();
  if (trimmedName) return trimmedName;
  const trimmedSymbol = (symbol ?? "").trim();
  if (trimmedSymbol) return trimmedSymbol;
  return "已移除標的";
}

function formatAssetClass(raw: string | null | undefined): string {
  switch ((raw ?? "").trim().toLowerCase()) {
    case "stock":
      return "股票";
    case "etf":
      return "ETF";
    case "fund":
      return "基金";
    default:
      return "";
  }
}

export type ExportTransactionRow = {
  id: string;
  date: string;
  amount: number;
  currency: string | null;
  exchange_rate: number | null;
  dest_funding_id: string | null;
  description: string | null;
  kind: string | null;
  is_deleted: number;
  category_name: string | null;
  group_name: string | null;
  src_funding_name: string | null;
  src_bank_name: string | null;
  dst_funding_name: string | null;
  dst_bank_name: string | null;
};

export function buildTransactionsCsv(
  rows: ReadonlyArray<ExportTransactionRow>,
  rates: ExchangeRatesMap,
): { csv: string; rowCount: number } {
  const filtered = rows
    .filter((r) => {
      if (r.is_deleted === 1) return false;
      const kind = (r.kind ?? "").trim();
      return kind === "" || kind === "cash";
    })
    .slice()
    .sort(compareByDateDescIdDesc);

  const csvRows = filtered.map((r) => {
    const amount = Number(r.amount) || 0;
    const isTransfer = r.dest_funding_id != null;
    const txType = isTransfer
      ? "轉帳"
      : amount > 0
        ? "收入"
        : amount < 0
          ? "支出"
          : "其他";
    const ccy = normalizeCurrency(r.currency);
    const rate = resolveLockedRate(ccy, r.exchange_rate, rates);
    const amountTwd = toTwd(amount, ccy, rates, r.exchange_rate);
    const srcLabel = formatExportFundingLabel(
      r.src_bank_name,
      r.src_funding_name,
    );
    const dstLabel = isTransfer
      ? formatExportFundingLabel(r.dst_bank_name, r.dst_funding_name)
      : "";

    return [
      csvTextCell(r.date),
      csvTextCell(txType),
      csvTextCell(r.group_name ?? ""),
      csvTextCell(r.category_name ?? ""),
      csvTextCell(srcLabel),
      csvTextCell(dstLabel),
      csvTextCell(ccy),
      csvNumberCell(amount),
      csvNumberCell(rate),
      csvNumberCell(amountTwd),
      csvTextCell(r.description ?? ""),
      csvTextCell(r.id),
    ];
  });

  return {
    csv: serializeCsv(TRANSACTIONS_CSV_HEADERS, csvRows),
    rowCount: csvRows.length,
  };
}

export type ExportInvestmentRow = {
  id: string;
  date: string;
  amount: number;
  quantity: number | null;
  currency: string | null;
  exchange_rate: number | null;
  description: string | null;
  kind: string | null;
  is_deleted: number;
  instrument_symbol: string | null;
  instrument_name: string | null;
  instrument_asset_class: string | null;
  instrument_currency: string | null;
  src_funding_name: string | null;
  src_bank_name: string | null;
};

function formatInvestmentKind(kind: string, id: string): string {
  switch (kind) {
    case "buy":
      return id.startsWith("drip-") ? "配息再投資買入" : "買入";
    case "sell":
      return "賣出";
    case "fee":
      return "手續費";
    case "realized":
      return "已實現損益";
    default:
      return kind;
  }
}

export function buildInvestmentsCsv(
  rows: ReadonlyArray<ExportInvestmentRow>,
  rates: ExchangeRatesMap,
): { csv: string; rowCount: number } {
  const filtered = rows
    .filter((r) => {
      if (r.is_deleted === 1) return false;
      const kind = (r.kind ?? "").trim();
      return INVEST_KINDS.has(kind);
    })
    .slice()
    .sort(compareByDateDescIdDesc);

  const csvRows = filtered.map((r) => {
    const kind = (r.kind ?? "").trim();
    const amount = Number(r.amount) || 0;
    const ccy = normalizeCurrency(r.currency, r.instrument_currency);
    const rate = resolveLockedRate(ccy, r.exchange_rate, rates);
    const amountTwd = toTwd(amount, ccy, rates, r.exchange_rate);
    const qty =
      r.quantity != null && Number.isFinite(Number(r.quantity))
        ? Number(r.quantity)
        : null;
    const srcLabel = formatExportFundingLabel(
      r.src_bank_name,
      r.src_funding_name,
    );

    return [
      csvTextCell(r.date),
      csvTextCell(formatInvestmentKind(kind, r.id)),
      csvTextCell(r.instrument_symbol ?? ""),
      csvTextCell(formatInstrumentName(r.instrument_symbol, r.instrument_name)),
      csvTextCell(formatAssetClass(r.instrument_asset_class)),
      csvNumberCell(qty),
      csvTextCell(ccy),
      csvNumberCell(amount),
      csvNumberCell(rate),
      csvNumberCell(amountTwd),
      csvTextCell(srcLabel),
      csvTextCell(r.description ?? ""),
      csvTextCell(r.id),
    ];
  });

  return {
    csv: serializeCsv(INVESTMENTS_CSV_HEADERS, csvRows),
    rowCount: csvRows.length,
  };
}

export type ExportDividendRow = {
  id: string;
  date: string;
  amount: number;
  currency: string | null;
  exchange_rate: number | null;
  description: string | null;
  kind: string | null;
  is_deleted: number;
  instrument_symbol: string | null;
  instrument_name: string | null;
  instrument_currency: string | null;
  src_funding_name: string | null;
  src_bank_name: string | null;
};

export function buildDividendsCsv(
  rows: ReadonlyArray<ExportDividendRow>,
  dripBuyIds: ReadonlySet<string>,
  rates: ExchangeRatesMap,
): { csv: string; rowCount: number } {
  const filtered = rows
    .filter((r) => r.is_deleted !== 1 && (r.kind ?? "").trim() === "dividend")
    .slice()
    .sort(compareByDateDescIdDesc);

  const csvRows = filtered.map((r) => {
    const amount = Math.abs(Number(r.amount) || 0);
    const ccy = normalizeCurrency(r.currency, r.instrument_currency);
    const rate = resolveLockedRate(ccy, r.exchange_rate, rates);
    const amountTwd = Math.abs(toTwd(amount, ccy, rates, r.exchange_rate));
    const isDrip =
      r.id.startsWith("div-") && dripBuyIds.has(`drip-${r.id.slice(4)}`);
    const srcLabel = formatExportFundingLabel(
      r.src_bank_name,
      r.src_funding_name,
    );

    return [
      csvTextCell(r.date),
      csvTextCell(r.instrument_symbol ?? ""),
      csvTextCell(formatInstrumentName(r.instrument_symbol, r.instrument_name)),
      csvTextCell(ccy),
      csvNumberCell(amount),
      csvNumberCell(rate),
      csvNumberCell(amountTwd),
      csvTextCell(isDrip ? "再投資" : "現金"),
      csvTextCell(srcLabel),
      csvTextCell(r.description ?? ""),
      csvTextCell(r.id),
    ];
  });

  return {
    csv: serializeCsv(DIVIDENDS_CSV_HEADERS, csvRows),
    rowCount: csvRows.length,
  };
}

export async function exportPersonalCsv(
  db: D1Database,
  userId: string,
  params: ExportCsvParams,
  ratesOverride?: ExchangeRatesMap,
): Promise<ExportCsvResult> {
  const { start, end, scopeTag } = resolveExportDateRange(params);
  const filename = `fin-tank-${params.dataset}-${scopeTag}.csv`;
  const rates = ratesOverride ?? (await loadExchangeRates(db));

  if (params.dataset === "transactions") {
    const { results } = await db
      .prepare(
        `SELECT t.id, t.date, t.amount, t.currency, t.exchange_rate,
                t.dest_funding_id, t.description, t.kind, t.is_deleted,
                c.name AS category_name,
                g.name AS group_name,
                sf.name AS src_funding_name,
                sb.name AS src_bank_name,
                df.name AS dst_funding_name,
                dbk.name AS dst_bank_name
         FROM transactions t
         LEFT JOIN categories c
           ON c.user_id = t.user_id AND c.id = t.category_id
         LEFT JOIN category_groups g
           ON g.user_id = t.user_id AND g.id = c.group_id
         LEFT JOIN funding_locations sf
           ON sf.user_id = t.user_id AND sf.id = t.source_funding_id
         LEFT JOIN banks sb
           ON sb.user_id = t.user_id AND sb.id = sf.bank_id
         LEFT JOIN funding_locations df
           ON df.user_id = t.user_id AND df.id = t.dest_funding_id
         LEFT JOIN banks dbk
           ON dbk.user_id = t.user_id AND dbk.id = df.bank_id
         WHERE t.user_id = ?
           AND t.is_deleted = 0
           AND t.date >= ?
           AND t.date < ?
           AND (t.kind IS NULL OR t.kind = 'cash')
         ORDER BY t.date DESC, t.id DESC`,
      )
      .bind(userId, start, end)
      .all<ExportTransactionRow>();

    const { csv, rowCount } = buildTransactionsCsv(results || [], rates);
    return { csv, filename, rowCount };
  }

  if (params.dataset === "investments") {
    const { results } = await db
      .prepare(
        `SELECT t.id, t.date, t.amount, t.quantity, t.currency, t.exchange_rate,
                t.description, t.kind, t.is_deleted,
                i.symbol AS instrument_symbol,
                i.name AS instrument_name,
                i.asset_class AS instrument_asset_class,
                i.currency AS instrument_currency,
                sf.name AS src_funding_name,
                sb.name AS src_bank_name
         FROM transactions t
         LEFT JOIN positions p
           ON p.user_id = t.user_id AND p.id = t.position_id
         LEFT JOIN instruments i
           ON i.user_id = t.user_id AND i.id = p.instrument_id
         LEFT JOIN funding_locations sf
           ON sf.user_id = t.user_id AND sf.id = t.source_funding_id
         LEFT JOIN banks sb
           ON sb.user_id = t.user_id AND sb.id = sf.bank_id
         WHERE t.user_id = ?
           AND t.is_deleted = 0
           AND t.date >= ?
           AND t.date < ?
           AND t.kind IN ('buy', 'sell', 'fee', 'realized')
         ORDER BY t.date DESC, t.id DESC`,
      )
      .bind(userId, start, end)
      .all<ExportInvestmentRow>();

    const { csv, rowCount } = buildInvestmentsCsv(results || [], rates);
    return { csv, filename, rowCount };
  }

  const [divRes, dripRes] = await Promise.all([
    db
      .prepare(
        `SELECT t.id, t.date, t.amount, t.currency, t.exchange_rate,
                t.description, t.kind, t.is_deleted,
                i.symbol AS instrument_symbol,
                i.name AS instrument_name,
                i.currency AS instrument_currency,
                sf.name AS src_funding_name,
                sb.name AS src_bank_name
         FROM transactions t
         LEFT JOIN positions p
           ON p.user_id = t.user_id AND p.id = t.position_id
         LEFT JOIN instruments i
           ON i.user_id = t.user_id AND i.id = p.instrument_id
         LEFT JOIN funding_locations sf
           ON sf.user_id = t.user_id AND sf.id = t.source_funding_id
         LEFT JOIN banks sb
           ON sb.user_id = t.user_id AND sb.id = sf.bank_id
         WHERE t.user_id = ?
           AND t.is_deleted = 0
           AND t.date >= ?
           AND t.date < ?
           AND t.kind = 'dividend'
         ORDER BY t.date DESC, t.id DESC`,
      )
      .bind(userId, start, end)
      .all<ExportDividendRow>(),
    db
      .prepare(
        `SELECT id
         FROM transactions
         WHERE user_id = ?
           AND is_deleted = 0
           AND kind = 'buy'
           AND id LIKE 'drip-%'
           AND date >= ?
           AND date < ?`,
      )
      .bind(userId, start, end)
      .all<{ id: string }>(),
  ]);

  const dripBuyIds = new Set((dripRes.results || []).map((r) => r.id));
  const { csv, rowCount } = buildDividendsCsv(
    divRes.results || [],
    dripBuyIds,
    rates,
  );
  return { csv, filename, rowCount };
}

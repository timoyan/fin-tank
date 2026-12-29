/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import {
  buildDividendsCsv,
  buildInvestmentsCsv,
  buildTransactionsCsv,
  csvNumberCell,
  csvTextCell,
  DIVIDENDS_CSV_HEADERS,
  escapeCsvCell,
  formatExportFundingLabel,
  INVESTMENTS_CSV_HEADERS,
  parseExportCsvParams,
  sanitizeCsvText,
  serializeCsv,
  TRANSACTIONS_CSV_HEADERS,
} from "./csvExport";

describe("csvExport pure helpers", () => {
  it("neutralizes spreadsheet formula injection on text cells only", () => {
    expect(sanitizeCsvText("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(sanitizeCsvText("+1234")).toBe("'+1234");
    expect(sanitizeCsvText("-cmd")).toBe("'-cmd");
    expect(sanitizeCsvText("@evil")).toBe("'@evil");
    expect(sanitizeCsvText("\tfoo")).toBe("'\tfoo");
    expect(sanitizeCsvText("\rbar")).toBe("'\rbar");
    expect(sanitizeCsvText("正常備註")).toBe("正常備註");
    expect(csvTextCell('=HYPERLINK("http://x","a")')).toBe(
      `"'=HYPERLINK(""http://x"",""a"")"`,
    );
  });

  it("keeps numeric cells including negative amounts unprefixed", () => {
    expect(csvNumberCell(-1200)).toBe("-1200");
    expect(csvNumberCell(0)).toBe("0");
    expect(csvNumberCell(-0)).toBe("0");
    expect(csvNumberCell(31.5)).toBe("31.5");
    expect(csvNumberCell(null)).toBe("");
    expect(csvNumberCell(Number.NaN)).toBe("");
    expect(csvNumberCell(Number.POSITIVE_INFINITY)).toBe("");
  });

  it("escapes commas, quotes, and newlines per RFC 4180 and prepends UTF-8 BOM + CRLF", () => {
    expect(escapeCsvCell('a,"b"\nc')).toBe('"a,""b""\nc"');
    const csv = serializeCsv(["欄1", "欄2"], [["v1", "v2"]]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toBe("\uFEFF欄1,欄2\r\nv1,v2");
  });

  it("formats funding labels with optional bank prefix", () => {
    expect(formatExportFundingLabel("台新", "Richart")).toBe("台新 - Richart");
    expect(formatExportFundingLabel("", "現金")).toBe("現金");
    expect(formatExportFundingLabel("中信", null)).toBe("中信");
    expect(formatExportFundingLabel(null, null)).toBe("");
  });

  it("validates query params and boundary values", () => {
    expect(
      parseExportCsvParams(
        new URL(
          "http://localhost/api/export/csv?dataset=transactions&period=year&year=1970",
        ),
      ),
    ).toEqual({
      ok: true,
      value: {
        dataset: "transactions",
        period: "year",
        year: 1970,
        month: null,
      },
    });

    expect(
      parseExportCsvParams(
        new URL(
          "http://localhost/api/export/csv?dataset=dividends&period=month&year=2100&month=09",
        ),
      ),
    ).toEqual({
      ok: true,
      value: { dataset: "dividends", period: "month", year: 2100, month: 9 },
    });

    expect(
      parseExportCsvParams(
        new URL(
          "http://localhost/api/export/csv?dataset=bad&period=year&year=2026",
        ),
      ).ok,
    ).toBe(false);
    expect(
      parseExportCsvParams(
        new URL(
          "http://localhost/api/export/csv?dataset=transactions&period=day&year=2026",
        ),
      ).ok,
    ).toBe(false);
    expect(
      parseExportCsvParams(
        new URL(
          "http://localhost/api/export/csv?dataset=transactions&period=year&year=1969",
        ),
      ).ok,
    ).toBe(false);
    expect(
      parseExportCsvParams(
        new URL(
          "http://localhost/api/export/csv?dataset=transactions&period=year&year=2101",
        ),
      ).ok,
    ).toBe(false);
    expect(
      parseExportCsvParams(
        new URL(
          "http://localhost/api/export/csv?dataset=transactions&period=month&year=2026",
        ),
      ).ok,
    ).toBe(false);
    expect(
      parseExportCsvParams(
        new URL(
          "http://localhost/api/export/csv?dataset=transactions&period=month&year=2026&month=13",
        ),
      ).ok,
    ).toBe(false);
  });

  it("builds transactions CSV with header-only empty case, transfers, formula safety, and FX fallback", () => {
    const empty = buildTransactionsCsv([], {});
    expect(empty.rowCount).toBe(0);
    expect(empty.csv).toBe(`\uFEFF${TRANSACTIONS_CSV_HEADERS.join(",")}`);

    const { csv, rowCount } = buildTransactionsCsv(
      [
        {
          id: "tx-1",
          date: "2026-12-01",
          amount: -100,
          currency: "USD",
          exchange_rate: 0,
          dest_funding_id: null,
          description: "=1+1",
          kind: "cash",
          is_deleted: 0,
          category_name: "餐飲",
          group_name: "生活",
          src_funding_name: "美金帳戶",
          src_bank_name: "富邦",
          dst_funding_name: null,
          dst_bank_name: null,
        },
        {
          id: "tx-2",
          date: "2026-12-02",
          amount: 5000,
          currency: "TWD",
          exchange_rate: 1,
          dest_funding_id: "f-dest",
          description: '轉入, "儲蓄"',
          kind: null,
          is_deleted: 0,
          category_name: null,
          group_name: null,
          src_funding_name: "薪轉戶",
          src_bank_name: "國泰",
          dst_funding_name: "存款",
          dst_bank_name: "台新",
        },
        {
          id: "tx-del",
          date: "2026-12-03",
          amount: -999,
          currency: "TWD",
          exchange_rate: 1,
          dest_funding_id: null,
          description: "deleted",
          kind: "cash",
          is_deleted: 1,
          category_name: null,
          group_name: null,
          src_funding_name: null,
          src_bank_name: null,
          dst_funding_name: null,
          dst_bank_name: null,
        },
      ],
      { USD: 0.03125 },
    );

    expect(rowCount).toBe(2);
    const lines = csv.slice(1).split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe(
      `2026-12-02,轉帳,,,國泰 - 薪轉戶,台新 - 存款,TWD,5000,1,5000,"轉入, ""儲蓄""",tx-2`,
    );
    expect(lines[2]).toBe(
      "2026-12-01,支出,生活,餐飲,富邦 - 美金帳戶,,USD,-100,0.03125,-3200,'=1+1,tx-1",
    );
  });

  it("builds investments CSV including DRIP buy, asset classes, and removed-holding fallback", () => {
    const empty = buildInvestmentsCsv([], {});
    expect(empty.rowCount).toBe(0);
    expect(empty.csv).toBe(`\uFEFF${INVESTMENTS_CSV_HEADERS.join(",")}`);

    const { csv, rowCount } = buildInvestmentsCsv(
      [
        {
          id: "drip-pos1-1",
          date: "2026-06-15",
          amount: -500,
          quantity: 20,
          currency: "TWD",
          exchange_rate: 1,
          description: "再投資",
          kind: "buy",
          is_deleted: 0,
          instrument_symbol: "00878",
          instrument_name: "國泰永續高股息",
          instrument_asset_class: "etf",
          instrument_currency: "TWD",
          src_funding_name: "交割戶",
          src_bank_name: "元大",
        },
        {
          id: "fee-1",
          date: "2026-06-14",
          amount: -20,
          quantity: null,
          currency: "TWD",
          exchange_rate: 1,
          description: null,
          kind: "fee",
          is_deleted: 0,
          instrument_symbol: null,
          instrument_name: null,
          instrument_asset_class: null,
          instrument_currency: null,
          src_funding_name: "交割戶",
          src_bank_name: null,
        },
      ],
      {},
    );

    expect(rowCount).toBe(2);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[1]).toBe(
      "2026-06-15,配息再投資買入,00878,國泰永續高股息,ETF,20,TWD,-500,1,-500,元大 - 交割戶,再投資,drip-pos1-1",
    );
    expect(lines[2]).toBe(
      "2026-06-14,手續費,,已移除標的,,,TWD,-20,1,-20,交割戶,,fee-1",
    );
  });

  it("builds dividends CSV distinguishing DRIP vs cash and normalizing amounts positive", () => {
    const empty = buildDividendsCsv([], new Set(), {});
    expect(empty.rowCount).toBe(0);
    expect(empty.csv).toBe(`\uFEFF${DIVIDENDS_CSV_HEADERS.join(",")}`);

    const { csv, rowCount } = buildDividendsCsv(
      [
        {
          id: "div-p1-1",
          date: "2026-06-15",
          amount: 500,
          currency: "TWD",
          exchange_rate: 1,
          description: "配息再投資",
          kind: "dividend",
          is_deleted: 0,
          instrument_symbol: "00878",
          instrument_name: "國泰永續高股息",
          instrument_currency: "TWD",
          src_funding_name: "交割戶",
          src_bank_name: "元大",
        },
        {
          id: "div-p2-1",
          date: "2026-03-10",
          amount: -10,
          currency: "USD",
          exchange_rate: 0.03125,
          description: "現金配息",
          kind: "dividend",
          is_deleted: 0,
          instrument_symbol: "VT",
          instrument_name: "",
          instrument_currency: "USD",
          src_funding_name: "複委託",
          src_bank_name: "富邦",
        },
      ],
      new Set(["drip-p1-1"]),
      {},
    );

    expect(rowCount).toBe(2);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[1]).toBe(
      "2026-06-15,00878,國泰永續高股息,TWD,500,1,500,再投資,元大 - 交割戶,配息再投資,div-p1-1",
    );
    expect(lines[2]).toBe(
      "2026-03-10,VT,VT,USD,10,0.03125,320,現金,富邦 - 複委託,現金配息,div-p2-1",
    );
  });
});

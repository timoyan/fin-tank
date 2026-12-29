import { describe, expect, it } from "vitest";
import {
  type BackfillBillRow,
  type BackfillFundingRow,
  type BackfillTankTypeRow,
  type BackfillTxRow,
  buildBackfillInsertSql,
  computeHistoricalTankSnapshots,
  enumerateYearMonths,
  extractBillYearMonth,
  extractTxYearMonth,
} from "./netWorthTankBackfill";

const DEFAULT_TYPES: BackfillTankTypeRow[] = [
  { id: "cash", classification: "asset" },
  { id: "credit_card", classification: "liability" },
];

function makeTx(
  overrides: Partial<BackfillTxRow> & Pick<BackfillTxRow, "id" | "date">,
): BackfillTxRow {
  return {
    amount: 0,
    currency: "TWD",
    exchange_rate: null,
    source_funding_id: "f-cash",
    dest_funding_id: null,
    is_deleted: 0,
    kind: "cash",
    ...overrides,
  };
}

function makeBill(
  overrides: Partial<BackfillBillRow> & Pick<BackfillBillRow, "amount">,
): BackfillBillRow {
  return {
    debit_funding_id: "f-cash",
    paid_at: 0,
    bill_year_month: "2026-01",
    is_deleted: 0,
    ...overrides,
  };
}

describe("netWorthTankBackfill helpers", () => {
  it("normalizes transaction dates and bill year-months", () => {
    expect(extractTxYearMonth("2025-11-05")).toBe("2025-11");
    expect(extractTxYearMonth("2025.12.31")).toBe("2025-12");
    expect(extractTxYearMonth(" 2026-01-01T12:00:00Z ")).toBe("2026-01");
    expect(extractTxYearMonth("bad-date")).toBeNull();
    expect(extractTxYearMonth("2026-13-01")).toBeNull();

    // 2026-02-28T16:30:00Z === 2026-03-01 00:30:00 Asia/Taipei -> 2026-03
    expect(
      extractBillYearMonth(
        makeBill({
          amount: 1000,
          paid_at: Date.parse("2026-02-28T16:30:00.000Z"),
          bill_year_month: "2026-02",
        }),
      ),
    ).toBe("2026-03");

    // Fallback when paid_at is 0
    expect(
      extractBillYearMonth(
        makeBill({
          amount: 1000,
          paid_at: 0,
          bill_year_month: "2026.01",
        }),
      ),
    ).toBe("2026-01");

    expect(
      extractBillYearMonth(
        makeBill({
          amount: 1000,
          paid_at: 0,
          bill_year_month: "invalid",
        }),
      ),
    ).toBeNull();
  });

  it("enumerates year-months across year boundaries", () => {
    expect(enumerateYearMonths("2025-11", "2026-02")).toEqual([
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
    expect(enumerateYearMonths("2026-05", "2026-04")).toEqual([]);
    expect(enumerateYearMonths("bad", "2026-04")).toEqual([]);
  });
});

describe("computeHistoricalTankSnapshots", () => {
  // 2026-04-15 12:00:00 Asia/Taipei -> current=2026-04, maxAllowed=2026-03
  const NOW_MS = Date.parse("2026-04-15T04:00:00.000Z");

  it("replays forward with carry-forward empty months and Dec->Jan rollover", () => {
    const funding: BackfillFundingRow[] = [
      { id: "f-cash", kind: "cash", currency: "TWD", balance: 1700 },
    ];
    const txs: BackfillTxRow[] = [
      makeTx({ id: "t1", date: "2025-11-10", amount: 1000 }),
      makeTx({ id: "t2", date: "2026-01-05", amount: 500 }),
      // Current Taipei month (2026-04): excluded from points, included in replayed_current
      makeTx({ id: "t3", date: "2026-04-02", amount: 200 }),
    ];

    const res = computeHistoricalTankSnapshots({
      funding,
      tankTypes: DEFAULT_TYPES,
      transactions: txs,
      bills: [],
      rates: {},
      nowMs: NOW_MS,
    });

    expect(res.points.map((p) => [p.year_month, p.tanks_twd])).toEqual([
      ["2025-11", 1000],
      ["2025-12", 1000],
      ["2026-01", 1500],
      ["2026-02", 1500],
      ["2026-03", 1500],
    ]);
    for (const p of res.points) {
      expect(p.portfolio_twd).toBe(0);
      expect(p.shared_books_twd).toBe(0);
      expect(p.loans_twd).toBe(0);
      expect(p.source).toBe("manual");
      expect(p.existing_source).toBeNull();
      expect(p.will_insert).toBe(true);
    }
    expect(res.stored_current_asset_tanks_twd).toBe(1700);
    expect(res.replayed_current_asset_tanks_twd).toBe(1700);
    expect(res.drift_twd).toBe(0);
  });

  it("excludes liabilities, soft-deleted rows, realized txs, and handles transfers", () => {
    const funding: BackfillFundingRow[] = [
      { id: "f-a", kind: "cash", currency: "TWD", balance: 4500 },
      { id: "f-b", kind: "cash", currency: "TWD", balance: 2000 },
      { id: "f-cc", kind: "credit_card", currency: "TWD", balance: -500 },
    ];
    const txs: BackfillTxRow[] = [
      makeTx({
        id: "t1",
        date: "2026-01-01",
        source_funding_id: "f-a",
        amount: 10000,
      }),
      // Asset-to-asset transfer: neutral to total asset tanks_twd
      makeTx({
        id: "t2",
        date: "2026-01-10",
        source_funding_id: "f-a",
        dest_funding_id: "f-b",
        amount: 2000,
      }),
      // Asset-to-credit_card transfer: reduces total asset tanks_twd
      makeTx({
        id: "t3",
        date: "2026-01-15",
        source_funding_id: "f-a",
        dest_funding_id: "f-cc",
        amount: 3000,
      }),
      // Credit card spending: excluded from asset tanks
      makeTx({
        id: "t4",
        date: "2026-01-20",
        source_funding_id: "f-cc",
        amount: -3500,
      }),
      // Deleted tx: excluded
      makeTx({
        id: "t5",
        date: "2026-01-22",
        source_funding_id: "f-a",
        amount: -999,
        is_deleted: 1,
      }),
      // Realized tx: excluded
      makeTx({
        id: "t6",
        date: "2026-01-25",
        source_funding_id: "f-a",
        amount: 888,
        kind: "realized",
      }),
    ];
    const bills: BackfillBillRow[] = [
      makeBill({
        amount: 500,
        debit_funding_id: "f-a",
        paid_at: Date.parse("2026-01-28T02:00:00.000Z"),
        bill_year_month: "2026-01",
      }),
      // Deleted bill: excluded
      makeBill({
        amount: 900,
        debit_funding_id: "f-a",
        paid_at: Date.parse("2026-01-28T02:00:00.000Z"),
        bill_year_month: "2026-01",
        is_deleted: 1,
      }),
      // Zero-amount bill: excluded
      makeBill({
        amount: 0,
        debit_funding_id: "f-a",
        paid_at: Date.parse("2026-01-28T02:00:00.000Z"),
        bill_year_month: "2026-01",
      }),
    ];

    const res = computeHistoricalTankSnapshots({
      funding,
      tankTypes: DEFAULT_TYPES,
      transactions: txs,
      bills,
      rates: {},
      toMonth: "2026-01",
      nowMs: NOW_MS,
    });

    // f-a = 10000 - 2000 - 3000 - 500 = 4500; f-b = 2000; total asset = 6500
    expect(res.points).toHaveLength(1);
    expect(res.points[0]?.tanks_twd).toBe(6500);
    expect(res.replayed_current_asset_tanks_twd).toBe(6500);
    expect(res.stored_current_asset_tanks_twd).toBe(6500);
    expect(res.drift_twd).toBe(0);
  });

  it("handles multi-currency asset tanks using rates and locked exchange_rate", () => {
    // 1 TWD = 0.03125 USD (1 USD = 32 TWD); 1 TWD = 5 JPY (1 JPY = 0.2 TWD)
    const rates = { USD: 0.03125, JPY: 5 };
    const funding: BackfillFundingRow[] = [
      { id: "f-usd", kind: "cash", currency: "USD", balance: 131.25 },
      { id: "f-twd", kind: "cash", currency: "TWD", balance: 2500 },
    ];
    const txs: BackfillTxRow[] = [
      makeTx({
        id: "t1",
        date: "2026-02-01",
        source_funding_id: "f-usd",
        amount: 100,
        currency: "USD",
      }),
      // TWD tx into USD tank uses global rates["USD"] = 0.03125 -> 1000 * 0.03125 = 31.25 USD
      makeTx({
        id: "t2",
        date: "2026-02-10",
        source_funding_id: "f-usd",
        amount: 1000,
        currency: "TWD",
      }),
      // JPY tx into TWD tank with locked exchange_rate = 4 (10000 / 4 = 2500 TWD, overriding global 5)
      makeTx({
        id: "t3",
        date: "2026-02-12",
        source_funding_id: "f-twd",
        amount: 10000,
        currency: "JPY",
        exchange_rate: 4,
      }),
    ];

    const res = computeHistoricalTankSnapshots({
      funding,
      tankTypes: DEFAULT_TYPES,
      transactions: txs,
      bills: [],
      rates,
      toMonth: "2026-02",
      nowMs: NOW_MS,
    });

    // f-usd: 131.25 USD = 4200 TWD; f-twd: 2500 TWD -> total 6700 TWD
    expect(res.points[0]?.tanks_twd).toBe(6700);
    expect(res.drift_twd).toBe(0);
  });

  it("uses Asia/Taipei timezone for bill paid_at and falls back to bill_year_month", () => {
    const funding: BackfillFundingRow[] = [
      { id: "f-cash", kind: "cash", currency: "TWD", balance: 7000 },
    ];
    const txs: BackfillTxRow[] = [
      makeTx({ id: "t1", date: "2026-01-05", amount: 10000 }),
    ];
    const bills: BackfillBillRow[] = [
      // paid_at = 0 -> falls back to bill_year_month = 2026-01
      makeBill({
        amount: 1000,
        debit_funding_id: "f-cash",
        paid_at: 0,
        bill_year_month: "2026-01",
      }),
      // 2026-02-28T16:30:00Z === 2026-03-01 00:30:00 Asia/Taipei -> lands in 2026-03
      makeBill({
        amount: 2000,
        debit_funding_id: "f-cash",
        paid_at: Date.parse("2026-02-28T16:30:00.000Z"),
        bill_year_month: "2026-02",
      }),
    ];

    const res = computeHistoricalTankSnapshots({
      funding,
      tankTypes: DEFAULT_TYPES,
      transactions: txs,
      bills,
      rates: {},
      nowMs: NOW_MS,
    });

    expect(res.points.map((p) => [p.year_month, p.tanks_twd])).toEqual([
      ["2026-01", 9000],
      ["2026-02", 9000],
      ["2026-03", 7000],
    ]);
    expect(res.drift_twd).toBe(0);
  });

  it("pre-accumulates months before fromMonth and preserves existing sources", () => {
    const funding: BackfillFundingRow[] = [
      { id: "f-cash", kind: "cash", currency: "TWD", balance: 1500 },
    ];
    const txs: BackfillTxRow[] = [
      makeTx({ id: "t1", date: "2025-10-01", amount: 1000 }),
      makeTx({ id: "t2", date: "2026-01-01", amount: 300 }),
      makeTx({ id: "t3", date: "2026-03-01", amount: 200 }),
    ];
    const existing = new Map<string, "auto" | "manual">([
      ["2026-01", "auto"],
      ["2026-02", "manual"],
    ]);

    const res = computeHistoricalTankSnapshots({
      funding,
      tankTypes: DEFAULT_TYPES,
      transactions: txs,
      bills: [],
      rates: {},
      existingMonths: existing,
      fromMonth: "2026-01",
      nowMs: NOW_MS,
    });

    expect(res.points).toEqual([
      {
        year_month: "2026-01",
        tanks_twd: 1300,
        portfolio_twd: 0,
        shared_books_twd: 0,
        loans_twd: 0,
        source: "manual",
        existing_source: "auto",
        will_insert: false,
      },
      {
        year_month: "2026-02",
        tanks_twd: 1300,
        portfolio_twd: 0,
        shared_books_twd: 0,
        loans_twd: 0,
        source: "manual",
        existing_source: "manual",
        will_insert: false,
      },
      {
        year_month: "2026-03",
        tanks_twd: 1500,
        portfolio_twd: 0,
        shared_books_twd: 0,
        loans_twd: 0,
        source: "manual",
        existing_source: null,
        will_insert: true,
      },
    ]);
    expect(res.drift_twd).toBe(0);
  });

  it("reports non-zero drift_twd when stored balance differs from ledger", () => {
    const funding: BackfillFundingRow[] = [
      { id: "f-cash", kind: "cash", currency: "TWD", balance: 1234.56 },
    ];
    const txs: BackfillTxRow[] = [
      makeTx({ id: "t1", date: "2026-02-01", amount: 1000 }),
    ];

    const res = computeHistoricalTankSnapshots({
      funding,
      tankTypes: DEFAULT_TYPES,
      transactions: txs,
      bills: [],
      rates: {},
      nowMs: NOW_MS,
    });

    expect(res.stored_current_asset_tanks_twd).toBe(1234.56);
    expect(res.replayed_current_asset_tanks_twd).toBe(1000);
    expect(res.drift_twd).toBe(234.56);
  });

  it("rejects toMonth >= current Taipei month and invalid month bounds", () => {
    const baseOpts = {
      funding: [],
      tankTypes: DEFAULT_TYPES,
      transactions: [],
      bills: [],
      rates: {},
      nowMs: NOW_MS,
    };

    expect(() =>
      computeHistoricalTankSnapshots({ ...baseOpts, toMonth: "2026-04" }),
    ).toThrow(/max allowed past month/);
    expect(() =>
      computeHistoricalTankSnapshots({ ...baseOpts, toMonth: "2026-05" }),
    ).toThrow(/max allowed past month/);
    expect(() =>
      computeHistoricalTankSnapshots({ ...baseOpts, fromMonth: "2026-13" }),
    ).toThrow(/Invalid fromMonth/);
    expect(() =>
      computeHistoricalTankSnapshots({ ...baseOpts, toMonth: "invalid" }),
    ).toThrow(/Invalid toMonth/);
    expect(() =>
      computeHistoricalTankSnapshots({
        ...baseOpts,
        fromMonth: "2026-03",
        toMonth: "2026-02",
      }),
    ).toThrow(/fromMonth "2026-03" exceeds effective end month "2026-02"/);
    expect(() =>
      computeHistoricalTankSnapshots({ ...baseOpts, fromMonth: "2026-04" }),
    ).toThrow(/fromMonth "2026-04" exceeds effective end month "2026-03"/);
  });
});

describe("buildBackfillInsertSql", () => {
  it("emits INSERT OR IGNORE statements with single-quote escaping", () => {
    const sql = buildBackfillInsertSql(
      [
        { user_id: "u-o'connor", year_month: "2026-01", tanks_twd: 1234.567 },
        { user_id: "u-2", year_month: "2026-02", tanks_twd: -50 },
      ],
      1776225600000.9,
    );

    expect(sql).toBe(
      [
        "INSERT OR IGNORE INTO net_worth_snapshots (user_id, year_month, tanks_twd, portfolio_twd, shared_books_twd, loans_twd, source, captured_at) VALUES ('u-o''connor', '2026-01', 1234.57, 0, 0, 0, 'manual', 1776225600000);",
        "INSERT OR IGNORE INTO net_worth_snapshots (user_id, year_month, tanks_twd, portfolio_twd, shared_books_twd, loans_twd, source, captured_at) VALUES ('u-2', '2026-02', -50, 0, 0, 0, 'manual', 1776225600000);",
      ].join("\n"),
    );
  });

  it("returns empty string for empty rows and rejects invalid year_month", () => {
    expect(buildBackfillInsertSql([], 1000)).toBe("");
    expect(() =>
      buildBackfillInsertSql(
        [{ user_id: "u-1", year_month: "2026-99", tanks_twd: 100 }],
        1000,
      ),
    ).toThrow(/Invalid year_month/);
  });
});

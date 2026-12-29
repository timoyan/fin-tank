/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import {
  listBankBillPayments,
  listInstruments,
  listLoansWithRates,
  listPositions,
  listSchedules,
  toDomainBankBillPayment,
  toDomainInstrument,
  toDomainLoan,
  toDomainLoanRatePeriod,
  toDomainSchedule,
} from "./personalDomain";

type Row = Record<string, unknown>;

function fakeDb(resultsByOrder: Row[][]) {
  const statements: Array<{ sql: string; params: unknown[] }> = [];
  let next = 0;
  const db = {
    prepare(sql: string) {
      const entry = { sql, params: [] as unknown[] };
      statements.push(entry);
      return {
        bind(...params: unknown[]) {
          entry.params = params;
          return {
            all: async () => ({ results: resultsByOrder[next++] ?? [] }),
          };
        },
      };
    },
  } as unknown as D1Database;
  return { db, statements };
}

describe("personalDomain row mapping", () => {
  it("maps instrument rows with nullable fund source fields", () => {
    expect(
      toDomainInstrument({
        id: "inst_0050",
        symbol: "0050",
        name: "元大台灣50",
        currency: "TWD",
        asset_class: "etf",
        last_price: 185.5,
        last_price_at: 1,
        data_source_provider: null,
        data_source_code: null,
        last_synced_nav_date: null,
        updated_at: 1758700000000,
        is_deleted: 0,
      }),
    ).toEqual({
      id: "inst_0050",
      symbol: "0050",
      name: "元大台灣50",
      currency: "TWD",
      asset_class: "etf",
      last_price: 185.5,
      last_price_at: 1,
      data_source_provider: null,
      data_source_code: null,
      last_synced_nav_date: null,
      updated_at: 1758700000000,
      is_deleted: 0,
    });
  });

  it("normalizes bank bill amount, currency, paid_at, and empty note", () => {
    expect(
      toDomainBankBillPayment({
        id: "bbp1",
        bank_id: "bank_a",
        bill_year_month: "2026-08",
        amount: "1500.5",
        currency: "USD",
        debit_funding_id: "fl1",
        paid_at: "1758700000000",
        note: "",
        updated_at: 1,
        is_deleted: 0,
      }),
    ).toEqual({
      id: "bbp1",
      bank_id: "bank_a",
      bill_year_month: "2026-08",
      amount: 1500.5,
      currency: "TWD",
      debit_funding_id: "fl1",
      paid_at: 1758700000000,
      updated_at: 1,
      is_deleted: 0,
    });
    expect(toDomainBankBillPayment({ id: "x", note: "備註" }).note).toBe(
      "備註",
    );
  });

  it("maps loan and rate period rows", () => {
    expect(
      toDomainLoan({
        id: "loan1",
        name: "房貸",
        kind: "mortgage",
        currency: "TWD",
        original_principal: 100,
        balance: 80,
        payment_amount: 5,
        term_months: 240,
        payment_day: 5,
        debit_funding_id: "fl1",
        interest_category_id: "c1",
        principal_category_id: "c2",
        fee_category_id: null,
        start_date: "2024-01-01",
        end_date: "2044-01-01",
        grace_end_date: null,
        debit_from_date: "2026-01-01",
        status: "open",
        note: null,
        updated_at: 2,
        is_deleted: 0,
      }).kind,
    ).toBe("mortgage");

    expect(
      toDomainLoanRatePeriod({
        id: "lrp1",
        loan_id: "loan1",
        effective_from: "2024-01-01",
        annual_rate_pct: 2.1,
        updated_at: 1,
        is_deleted: 1,
      }).is_deleted,
    ).toBe(1);
  });

  it("maps schedule rows as sync-shaped snake_case", () => {
    const row = toDomainSchedule({
      id: "s1",
      name: "房租",
      kind: "cash",
      amount: 12000,
      source_funding_id: "fl1",
      rule_model: "v2",
      is_paused: 0,
      updated_at: 3,
      is_deleted: 0,
    });
    expect(row.id).toBe("s1");
    expect(row.rule_model).toBe("v2");
    expect(row.source_funding_id).toBe("fl1");
  });
});

describe("personalDomain list helpers", () => {
  it("listInstruments filters by user, includes tombstones, orders by symbol", async () => {
    const { db, statements } = fakeDb([
      [
        {
          id: "i1",
          symbol: "0050",
          name: "A",
          currency: "TWD",
          asset_class: "etf",
          last_price: 1,
          last_price_at: 0,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "i2",
          symbol: "2330",
          name: "B",
          currency: "TWD",
          asset_class: "stock",
          last_price: 2,
          last_price_at: 0,
          updated_at: 2,
          is_deleted: 1,
        },
      ],
    ]);
    const rows = await listInstruments(db, "u1");

    expect(statements[0].params).toEqual(["u1"]);
    expect(statements[0].sql).toContain("WHERE user_id = ?");
    expect(statements[0].sql).toContain("ORDER BY symbol COLLATE NOCASE");
    expect(statements[0].sql).not.toContain("is_deleted = 0");
    expect(rows.map((r) => r.id)).toEqual(["i1", "i2"]);
    expect(rows[1].is_deleted).toBe(1);
  });

  it("listPositions orders by instrument_id", async () => {
    const { db, statements } = fakeDb([
      [
        {
          id: "p1",
          instrument_id: "i1",
          quantity: 10,
          cost_basis: 100,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    ]);
    const rows = await listPositions(db, "u1");
    expect(statements[0].sql).toContain("ORDER BY instrument_id");
    expect(rows[0].quantity).toBe(10);
  });

  it("listLoansWithRates returns both collections from two statements", async () => {
    const { db, statements } = fakeDb([
      [
        {
          id: "loan1",
          name: "房貸",
          kind: "mortgage",
          currency: "TWD",
          original_principal: 1,
          balance: 1,
          payment_amount: 1,
          term_months: 1,
          payment_day: 1,
          debit_funding_id: "f",
          interest_category_id: "c1",
          principal_category_id: "c2",
          fee_category_id: null,
          start_date: "2024-01-01",
          end_date: "2044-01-01",
          grace_end_date: null,
          debit_from_date: "2026-01-01",
          status: "open",
          note: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      [
        {
          id: "lrp1",
          loan_id: "loan1",
          effective_from: "2024-01-01",
          annual_rate_pct: 2,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    ]);
    const data = await listLoansWithRates(db, "u1");
    expect(statements).toHaveLength(2);
    expect(data.loans.map((l) => l.id)).toEqual(["loan1"]);
    expect(data.loanRatePeriods.map((p) => p.id)).toEqual(["lrp1"]);
  });

  it("listSchedules includes soft-deleted rows", async () => {
    const { db } = fakeDb([
      [{ id: "s1", name: "A", updated_at: 1, is_deleted: 1 }],
    ]);
    expect((await listSchedules(db, "u1"))[0].is_deleted).toBe(1);
  });

  it("listBankBillPayments orders by paid_at desc", async () => {
    const { db, statements } = fakeDb([[]]);
    await listBankBillPayments(db, "u1");
    expect(statements[0].sql).toContain("ORDER BY paid_at DESC");
  });
});

import { describe, expect, it } from "vitest";
import {
  isFutureYearMonth,
  isTaipeiFirstOfMonth,
  isValidYearMonth,
  previousTaipeiMonth,
  sumOpenLoansTwd,
  toSnapshotRecord,
  validateSnapshotInput,
} from "./netWorthHistory";
import { currentTaipeiMonth } from "./projections";

describe("netWorthHistory pure helpers", () => {
  it("validates YYYY-MM format strictly", () => {
    expect(isValidYearMonth("1970-01")).toBe(true);
    expect(isValidYearMonth("2026-12")).toBe(true);
    expect(isValidYearMonth("2100-12")).toBe(true);
    expect(isValidYearMonth("1969-12")).toBe(false);
    expect(isValidYearMonth("2101-01")).toBe(false);
    expect(isValidYearMonth("2026-00")).toBe(false);
    expect(isValidYearMonth("2026-13")).toBe(false);
    expect(isValidYearMonth("2026-1")).toBe(false);
    expect(isValidYearMonth("2026/05")).toBe(false);
    expect(isValidYearMonth("")).toBe(false);
  });

  it("uses Asia/Taipei calendar month for future month guard", () => {
    // 2026-11-30T15:59:59Z === 2026-11-30 23:59:59 Asia/Taipei -> 2026-11
    const beforeMidnight = Date.parse("2026-11-30T15:59:59.000Z");
    // 2026-11-30T16:00:00Z === 2026-12-01 00:00:00 Asia/Taipei -> 2026-12
    const afterMidnight = Date.parse("2026-11-30T16:00:00.000Z");

    expect(currentTaipeiMonth(beforeMidnight)).toBe("2026-11");
    expect(currentTaipeiMonth(afterMidnight)).toBe("2026-12");

    expect(isFutureYearMonth("2026-11", beforeMidnight)).toBe(false);
    expect(isFutureYearMonth("2026-12", beforeMidnight)).toBe(true);
    expect(isFutureYearMonth("2026-12", afterMidnight)).toBe(false);
    expect(isFutureYearMonth("2027-01", afterMidnight)).toBe(true);
  });

  it("computes previousTaipeiMonth and isTaipeiFirstOfMonth across year boundary", () => {
    // 2026-12-31T15:59:59Z === 2026-12-31 23:59:59 Asia/Taipei
    const dec31 = Date.parse("2026-12-31T15:59:59.000Z");
    // 2026-12-31T16:05:00Z === 2027-01-01 00:05:00 Asia/Taipei
    const jan1 = Date.parse("2026-12-31T16:05:00.000Z");

    expect(isTaipeiFirstOfMonth(dec31)).toBe(false);
    expect(previousTaipeiMonth(dec31)).toBe("2026-11");

    expect(isTaipeiFirstOfMonth(jan1)).toBe(true);
    expect(previousTaipeiMonth(jan1)).toBe("2026-12");

    // 2026-03-01 00:05 Asia/Taipei -> 2026-02
    const mar1 = Date.parse("2026-02-28T16:05:00.000Z");
    expect(isTaipeiFirstOfMonth(mar1)).toBe(true);
    expect(previousTaipeiMonth(mar1)).toBe("2026-02");
  });

  it("computes derived totals with currency.js precision", () => {
    const rec = toSnapshotRecord({
      year_month: "2026-12",
      tanks_twd: 100.1,
      portfolio_twd: 200.2,
      shared_books_twd: 0.3,
      loans_twd: 50.15,
      source: "manual",
      captured_at: 123456,
    });
    expect(rec.total_twd).toBe(300.6);
    expect(rec.net_after_loans_twd).toBe(250.45);
    expect(rec.source).toBe("manual");
  });

  it("sums open loans with FX conversion and clamps negative balances to zero", () => {
    // rates: foreign currency units per 1 TWD (USD = 0.03125 -> 1 USD = 32 TWD)
    const rates = { USD: 0.03125 };
    const total = sumOpenLoansTwd(
      [
        { balance: 100000, currency: "TWD" },
        { balance: 100, currency: "USD" },
        { balance: -500, currency: "TWD" },
        { balance: null, currency: "TWD" },
      ],
      rates,
    );
    expect(total).toBe(103200);
  });

  it("validates snapshot request body constraints", () => {
    expect(
      validateSnapshotInput({
        tanks_twd: -500,
        portfolio_twd: 0,
        shared_books_twd: 100,
        loans_twd: 200,
      }),
    ).toEqual({
      ok: true,
      value: {
        tanks_twd: -500,
        portfolio_twd: 0,
        shared_books_twd: 100,
        loans_twd: 200,
      },
    });

    expect(validateSnapshotInput(null).ok).toBe(false);
    expect(validateSnapshotInput([]).ok).toBe(false);
    expect(
      validateSnapshotInput({
        tanks_twd: Number.NaN,
        portfolio_twd: 0,
        shared_books_twd: 0,
        loans_twd: 0,
      }).ok,
    ).toBe(false);
    expect(
      validateSnapshotInput({
        tanks_twd: 0,
        portfolio_twd: -1,
        shared_books_twd: 0,
        loans_twd: 0,
      }).ok,
    ).toBe(false);
    expect(
      validateSnapshotInput({
        tanks_twd: 0,
        portfolio_twd: 0,
        shared_books_twd: -1,
        loans_twd: 0,
      }).ok,
    ).toBe(false);
    expect(
      validateSnapshotInput({
        tanks_twd: 0,
        portfolio_twd: 0,
        shared_books_twd: 0,
        loans_twd: -1,
      }).ok,
    ).toBe(false);
    expect(
      validateSnapshotInput({
        tanks_twd: 1_000_000_000_001,
        portfolio_twd: 0,
        shared_books_twd: 0,
        loans_twd: 0,
      }).ok,
    ).toBe(false);
  });
});

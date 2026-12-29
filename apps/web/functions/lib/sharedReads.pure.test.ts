/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import {
  clampExpenseLimit,
  decodeExpenseCursor,
  encodeExpenseCursor,
  toSharedCapitalEvent,
  toSharedLedger,
  toSharedLedgerCategory,
  toSharedLedgerExpense,
  toSharedPortfolioBook,
} from "./sharedReads";

describe("expense cursor codec", () => {
  it("round-trips a cursor", () => {
    const encoded = encodeExpenseCursor({
      v: 1,
      d: "2026-09-20",
      id: "exp-9",
    });
    expect(encoded).not.toContain("{");
    expect(decodeExpenseCursor(encoded)).toEqual({
      v: 1,
      d: "2026-09-20",
      id: "exp-9",
    });
  });

  it("accepts an already URL-decoded token", () => {
    const raw = JSON.stringify({ v: 1, d: "2026-01-01", id: "e1" });
    expect(decodeExpenseCursor(raw)).toEqual({
      v: 1,
      d: "2026-01-01",
      id: "e1",
    });
  });

  it("rejects malformed and wrong-version tokens", () => {
    expect(decodeExpenseCursor("not-json")).toBeNull();
    expect(decodeExpenseCursor("")).toBeNull();
    expect(decodeExpenseCursor("%E0%A4%A")).toBeNull();
    expect(decodeExpenseCursor(JSON.stringify([1, 2]))).toBeNull();
    expect(
      decodeExpenseCursor(JSON.stringify({ d: "2026-01-01", id: "e1" })),
    ).toBeNull();
    expect(
      decodeExpenseCursor(JSON.stringify({ v: 2, d: "2026-01-01", id: "e1" })),
    ).toBeNull();
    expect(
      decodeExpenseCursor(JSON.stringify({ v: 1, d: "", id: "e1" })),
    ).toBeNull();
    expect(
      decodeExpenseCursor(JSON.stringify({ v: 1, d: "2026-01-01", id: 7 })),
    ).toBeNull();
  });
});

describe("clampExpenseLimit", () => {
  it("defaults, clamps, and ignores non-numeric input", () => {
    expect(clampExpenseLimit(null)).toBe(100);
    expect(clampExpenseLimit("")).toBe(100);
    expect(clampExpenseLimit("abc")).toBe(100);
    expect(clampExpenseLimit("0")).toBe(1);
    expect(clampExpenseLimit("-5")).toBe(1);
    expect(clampExpenseLimit("9999")).toBe(200);
    expect(clampExpenseLimit("25")).toBe(25);
    expect(clampExpenseLimit("25.9")).toBe(25);
  });
});

describe("row mappers", () => {
  it("aliases owner_user_id and normalizes legacy settled status", () => {
    expect(
      toSharedLedger({
        id: "L1",
        name: "日本行",
        start_date: "2026-09-01",
        end_date: "",
        note: null,
        status: "settled",
        owner_user_id: "u1",
        sharing_paused: 1,
        sharing_paused_at: null,
        updated_at: 1758700000000,
        is_deleted: 1,
      }),
    ).toEqual({
      id: "L1",
      name: "日本行",
      start_date: "2026-09-01",
      end_date: null,
      note: null,
      status: "closed",
      owner_user_id: "u1",
      sharing_paused: 1,
      sharing_paused_at: null,
      allow_mcp_access: 1,
      updated_at: 1758700000000,
      is_deleted: 1,
    });
  });

  it("falls back to user_id when the alias is absent", () => {
    expect(toSharedLedger({ id: "L1", user_id: "u9" }).owner_user_id).toBe(
      "u9",
    );
    expect(toSharedLedger({ id: "L1" }).owner_user_id).toBeNull();
    expect(toSharedLedger({ id: "L1", status: "whatever" }).status).toBe(
      "open",
    );
  });

  it("keeps split columns as JSON strings and coerces blanks to null", () => {
    const expense = toSharedLedgerExpense({
      id: "exp-1",
      ledger_id: "L1",
      date: "2026-09-20",
      category_id: "ledcat-1",
      entry_type: "weird",
      amount_twd: "1200",
      amount_foreign: null,
      foreign_currency: "",
      fee_twd: 30,
      description: "晚餐",
      payer: "",
      payer_user_id: "u1",
      pay_splits_json: '[{"user_id":"u1","amount":1200}]',
      cost_shares_json: null,
      created_by: "u1",
      receipt_url: "",
      receipts_json: null,
      voice_note_url: null,
      source: "",
      settled_tx_id: null,
      updated_at: 1758700000000,
      is_deleted: 0,
    });
    expect(expense.entry_type).toBe("expense");
    expect(expense.amount_twd).toBe(1200);
    expect(expense.amount_foreign).toBe(0);
    expect(expense.foreign_currency).toBeNull();
    expect(expense.payer).toBeNull();
    expect(expense.pay_splits_json).toBe('[{"user_id":"u1","amount":1200}]');
    expect(expense.cost_shares_json).toBeNull();
    expect(expense.source).toBe("manual");
    expect(expense.is_deleted).toBe(0);
  });

  it("maps ledger categories with the tombstone flag", () => {
    expect(
      toSharedLedgerCategory({
        id: "ledcat-1",
        ledger_id: "L1",
        name: "餐飲",
        updated_at: 5,
        is_deleted: 1,
      }),
    ).toEqual({
      id: "ledcat-1",
      ledger_id: "L1",
      name: "餐飲",
      updated_at: 5,
      is_deleted: 1,
    });
  });

  it("defaults book currency to TWD and normalizes status", () => {
    const book = toSharedPortfolioBook({
      id: "pbook-1",
      name: "家庭投資簿",
      currency: "JPY",
      status: "settled",
      user_id: "u1",
      sharing_paused: 0,
      sharing_paused_at: 12,
      updated_at: 3,
      is_deleted: 0,
    });
    expect(book.currency).toBe("TWD");
    expect(book.status).toBe("closed");
    expect(book.owner_user_id).toBe("u1");
    expect(book.sharing_paused_at).toBe(12);
  });

  it("falls back to contribute for an unknown capital event kind", () => {
    const event = toSharedCapitalEvent({
      id: "pce-1",
      book_id: "pbook-1",
      kind: "bogus",
      member_user_id: "u1",
      participant_id: "",
      amount: "50000",
      currency: "USD",
      note: null,
      created_by: null,
      date: "2026-09-01",
      updated_at: 4,
      is_deleted: 0,
    });
    expect(event.kind).toBe("contribute");
    expect(event.participant_id).toBeNull();
    expect(event.amount).toBe(50000);
    expect(event.currency).toBe("USD");
    expect(toSharedCapitalEvent({ kind: "pnl" }).kind).toBe("pnl");
    expect(toSharedCapitalEvent({ kind: "withdraw" }).kind).toBe("withdraw");
  });
});

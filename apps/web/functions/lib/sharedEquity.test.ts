import { describe, expect, it } from "vitest";
import { isClosedBookStatus, sharedMemberEquityTwd } from "./sharedEquity";

describe("isClosedBookStatus", () => {
  it("treats closed and settled as closed", () => {
    expect(isClosedBookStatus("closed")).toBe(true);
    expect(isClosedBookStatus("settled")).toBe(true);
    expect(isClosedBookStatus("open")).toBe(false);
    expect(isClosedBookStatus("active")).toBe(false);
  });
});

describe("sharedMemberEquityTwd", () => {
  it("adds the member's capital and pnl, skips guests, closed books, and loans", () => {
    const books = [
      { id: "open", currency: "TWD", is_deleted: 0, status: "open" },
      { id: "closed", currency: "TWD", is_deleted: 0, status: "closed" },
    ];
    const events = [
      {
        book_id: "open",
        member_user_id: "u1",
        kind: "contribute",
        amount: 100,
        is_deleted: 0,
      },
      {
        book_id: "open",
        member_user_id: "u1",
        kind: "pnl",
        amount: 20,
        is_deleted: 0,
      },
      {
        book_id: "open",
        member_user_id: "guest",
        kind: "contribute",
        amount: 999,
        is_deleted: 0,
      },
      {
        book_id: "closed",
        member_user_id: "u1",
        kind: "contribute",
        amount: 50,
        is_deleted: 0,
      },
    ];
    expect(
      sharedMemberEquityTwd(
        books,
        new Set(["open", "closed"]),
        events,
        "u1",
        {},
      ),
    ).toBe(120);
  });

  it("handles USD conversion, withdrawals, deleted books/events, and settled books", () => {
    const books = [
      { id: "usd-book", currency: "USD", is_deleted: 0, status: "open" },
      { id: "deleted-book", currency: "TWD", is_deleted: 1, status: "open" },
      { id: "settled-book", currency: "TWD", is_deleted: 0, status: "settled" },
      { id: "non-member", currency: "TWD", is_deleted: 0, status: "open" },
    ];
    const events = [
      {
        book_id: "usd-book",
        member_user_id: "u1",
        kind: "contribute",
        amount: 100,
        is_deleted: 0,
      },
      {
        book_id: "usd-book",
        member_user_id: "u1",
        kind: "withdraw",
        amount: 25,
        is_deleted: 0,
      },
      {
        book_id: "usd-book",
        member_user_id: "u1",
        kind: "contribute",
        amount: 500,
        is_deleted: 1,
      },
      {
        book_id: "deleted-book",
        member_user_id: "u1",
        kind: "contribute",
        amount: 200,
        is_deleted: 0,
      },
      {
        book_id: "settled-book",
        member_user_id: "u1",
        kind: "contribute",
        amount: 300,
        is_deleted: 0,
      },
      {
        book_id: "non-member",
        member_user_id: "u1",
        kind: "contribute",
        amount: 400,
        is_deleted: 0,
      },
    ];
    // toTwd(75, "USD", { USD: 0.03125 }) -> 75 / 0.03125 = 2400
    expect(
      sharedMemberEquityTwd(
        books,
        new Set(["usd-book", "deleted-book", "settled-book"]),
        events,
        "u1",
        { USD: 0.03125 },
      ),
    ).toBe(2400);
  });
});

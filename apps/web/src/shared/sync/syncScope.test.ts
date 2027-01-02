import { describe, expect, it } from "vitest";
import type {
  Ledger,
  LedgerMember,
  PortfolioBook,
  PortfolioMember,
} from "@/shared/model/finance/types";
import {
  LEDGER_CHANGE_KEYS,
  needsAnySharedPoll,
  needsSharedLedgerPoll,
  needsSharedPortfolioPoll,
  PERSONAL_CHANGE_KEYS,
  parseSyncScope,
  sharedPollIntervalMs,
} from "@/shared/sync/syncScope";

describe("PERSONAL_CHANGE_KEYS", () => {
  it("does not include leftover bankStatementProfiles", () => {
    expect(PERSONAL_CHANGE_KEYS).not.toContain("bankStatementProfiles");
  });

  it("includes bankBillPayments for cloud sync", () => {
    expect(PERSONAL_CHANGE_KEYS).toContain("bankBillPayments");
  });
});

describe("LEDGER_CHANGE_KEYS", () => {
  it("covers shared ledger and portfolio book entities", () => {
    expect(LEDGER_CHANGE_KEYS).toEqual([
      "ledgers",
      "ledgerCategories",
      "ledgerExpenses",
      "portfolioBooks",
      "portfolioCapitalEvents",
      "portfolioInstruments",
      "portfolioPositions",
      "portfolioTrades",
    ]);
  });
});

describe("parseSyncScope", () => {
  it("accepts all|personal|ledgers and defaults to all", () => {
    expect(parseSyncScope("personal")).toBe("personal");
    expect(parseSyncScope("ledgers")).toBe("ledgers");
    expect(parseSyncScope("all")).toBe("all");
    expect(parseSyncScope(null)).toBe("all");
    expect(parseSyncScope("nope")).toBe("all");
  });
});

describe("needsSharedLedgerPoll", () => {
  const openLedger = (id: string): Ledger => ({
    id,
    name: id,
    start_date: "2026-01-01",
    end_date: null,
    note: null,
    status: "open",
    owner_user_id: "u1",
    sharing_paused: 0,
    sharing_paused_at: null,
    updated_at: 1,
    is_deleted: 0,
  });

  const member = (ledgerId: string, userId: string): LedgerMember => ({
    ledger_id: ledgerId,
    user_id: userId,
    role: "editor",
    nickname: null,
    updated_at: 1,
  });

  it("is false for solo open ledger", () => {
    expect(
      needsSharedLedgerPoll([openLedger("L1")], [member("L1", "u1")]),
    ).toBe(false);
  });

  it("is true for open multi-member ledger", () => {
    expect(
      needsSharedLedgerPoll(
        [openLedger("L1")],
        [member("L1", "u1"), member("L1", "u2")],
      ),
    ).toBe(true);
  });

  it("ignores closed multi-member ledger", () => {
    const closed = { ...openLedger("L1"), status: "closed" as const };
    expect(
      needsSharedLedgerPoll([closed], [member("L1", "u1"), member("L1", "u2")]),
    ).toBe(false);
  });

  it("P4: with empty ledger rows, multi-member residual members still need poll", () => {
    expect(
      needsSharedLedgerPoll([], [member("L1", "u1"), member("L1", "u2")]),
    ).toBe(true);
    expect(needsSharedLedgerPoll([], [member("L1", "u1")])).toBe(false);
  });

  it("P4: optimistic solo ledger row does not hide multi-member residual poll", () => {
    expect(
      needsSharedLedgerPoll(
        [openLedger("L_local")],
        [member("L_local", "u1"), member("L1", "u1"), member("L1", "u2")],
      ),
    ).toBe(true);
  });

  it("105: empty members with open ledger needs poll (cold cache)", () => {
    expect(needsSharedLedgerPoll([openLedger("L1")], [])).toBe(true);
    expect(needsSharedLedgerPoll([openLedger("L1")], undefined)).toBe(true);
    expect(needsSharedLedgerPoll([], [])).toBe(false);
  });
});

describe("needsSharedPortfolioPoll", () => {
  const openBook = (id: string): PortfolioBook => ({
    id,
    name: id,
    currency: "TWD",
    status: "open",
    owner_user_id: "u1",
    sharing_paused: 0,
    sharing_paused_at: null,
    updated_at: 1,
    is_deleted: 0,
  });

  const member = (bookId: string, userId: string): PortfolioMember => ({
    book_id: bookId,
    user_id: userId,
    role: "editor",
    nickname: null,
    updated_at: 1,
  });

  it("is false for solo open book", () => {
    expect(
      needsSharedPortfolioPoll([openBook("B1")], [member("B1", "u1")]),
    ).toBe(false);
  });

  it("is true for open multi-member book", () => {
    expect(
      needsSharedPortfolioPoll(
        [openBook("B1")],
        [member("B1", "u1"), member("B1", "u2")],
      ),
    ).toBe(true);
  });

  it("ignores closed multi-member book", () => {
    const closed = { ...openBook("B1"), status: "closed" as const };
    expect(
      needsSharedPortfolioPoll(
        [closed],
        [member("B1", "u1"), member("B1", "u2")],
      ),
    ).toBe(false);
  });

  it("105: empty members with open book needs poll (cold cache)", () => {
    expect(needsSharedPortfolioPoll([openBook("B1")], [])).toBe(true);
    expect(needsSharedPortfolioPoll([openBook("B1")], undefined)).toBe(true);
    expect(needsSharedPortfolioPoll([], [])).toBe(false);
  });
});

describe("needsAnySharedPoll", () => {
  it("is true when only portfolio co-edit needs poll", () => {
    const book: PortfolioBook = {
      id: "B1",
      name: "B1",
      currency: "TWD",
      status: "open",
      owner_user_id: "u1",
      sharing_paused: 0,
      sharing_paused_at: null,
      updated_at: 1,
      is_deleted: 0,
    };
    const members: PortfolioMember[] = [
      {
        book_id: "B1",
        user_id: "u1",
        role: "editor",
        nickname: null,
        updated_at: 1,
      },
      {
        book_id: "B1",
        user_id: "u2",
        role: "editor",
        nickname: null,
        updated_at: 1,
      },
    ];
    expect(needsAnySharedPoll([], [], [book], members)).toBe(true);
  });

  it("is false when neither ledger nor portfolio needs poll", () => {
    expect(needsAnySharedPoll([], [], [], [])).toBe(false);
  });
});

describe("sharedPollIntervalMs", () => {
  it("stretches poll when WS healthy even with portfolio co-edit need (108)", () => {
    expect(
      sharedPollIntervalMs({
        wsConnected: true,
        needsLedgerPoll: true,
        needsPortfolioPoll: true,
      }),
    ).toBe(120_000);
  });

  it("stretches poll when WS healthy and only ledgers need poll", () => {
    expect(
      sharedPollIntervalMs({
        wsConnected: true,
        needsLedgerPoll: true,
        needsPortfolioPoll: false,
      }),
    ).toBe(120_000);
  });

  it("keeps fast poll when WS disconnected", () => {
    expect(
      sharedPollIntervalMs({
        wsConnected: false,
        needsLedgerPoll: true,
        needsPortfolioPoll: false,
      }),
    ).toBe(20_000);
  });

  it("keeps fast poll when WS down but portfolio needs poll", () => {
    expect(
      sharedPollIntervalMs({
        wsConnected: false,
        needsLedgerPoll: false,
        needsPortfolioPoll: true,
      }),
    ).toBe(20_000);
  });
});

import { describe, expect, it } from "vitest";
import { queryKeys } from "./queryKeys";

describe("queryKeys.personal", () => {
  it("exposes a stable personal invalidate prefix", () => {
    expect(queryKeys.personal.all).toEqual(["personal"]);
  });

  it("builds transactions list keys from filters", () => {
    expect(
      queryKeys.personal.transactions.list({
        from: "2026-01-01",
        to: "2026-01-31",
        categoryId: null,
        fundingId: "f1",
        excludeBuySell: false,
      }),
    ).toEqual([
      "personal",
      "transactions",
      "list",
      {
        from: "2026-01-01",
        to: "2026-01-31",
        categoryId: null,
        fundingId: "f1",
        excludeBuySell: false,
      },
    ]);
    expect(
      queryKeys.personal.transactions.list({
        positionId: "pos1",
        excludeBuySell: false,
      }),
    ).toEqual([
      "personal",
      "transactions",
      "list",
      { positionId: "pos1", excludeBuySell: false },
    ]);
    expect(queryKeys.personal.transactions.all).toEqual([
      "personal",
      "transactions",
    ]);
  });

  it("builds stats keys for year, invest-year, calendar, recent, net-worth", () => {
    expect(queryKeys.personal.stats.year(2026)).toEqual([
      "personal",
      "stats",
      "year",
      2026,
    ]);
    expect(queryKeys.personal.stats.investYear(2026)).toEqual([
      "personal",
      "stats",
      "invest-year",
      2026,
    ]);
    expect(queryKeys.personal.stats.calendar("2026-09")).toEqual([
      "personal",
      "stats",
      "calendar",
      "2026-09",
    ]);
    expect(queryKeys.personal.stats.recent).toEqual([
      "personal",
      "stats",
      "recent",
    ]);
    expect(queryKeys.personal.stats.netWorth).toEqual([
      "personal",
      "stats",
      "net-worth",
    ]);
    expect(queryKeys.personal.stats.netWorthHistory).toEqual([
      "personal",
      "stats",
      "net-worth-history",
    ]);
  });

  it("exposes static catalog keys whose leaf matches the route path", () => {
    expect(queryKeys.personal.catalog.all).toEqual(["personal", "catalog"]);
    expect(queryKeys.personal.catalog.banks).toEqual([
      "personal",
      "catalog",
      "banks",
    ]);
    expect(queryKeys.personal.catalog.funding).toEqual([
      "personal",
      "catalog",
      "funding",
    ]);
    expect(queryKeys.personal.catalog.categories).toEqual([
      "personal",
      "catalog",
      "categories",
    ]);
    expect(queryKeys.personal.catalog.ledgerCategoryTemplates).toEqual([
      "personal",
      "catalog",
      "ledger-category-templates",
    ]);
    expect(queryKeys.personal.catalog.tankTypes).toEqual([
      "personal",
      "catalog",
      "tank-types",
    ]);
    expect(queryKeys.personal.catalog.instruments).toEqual([
      "personal",
      "catalog",
      "instruments",
    ]);
    expect(queryKeys.personal.catalog.positions).toEqual([
      "personal",
      "catalog",
      "positions",
    ]);
    expect(queryKeys.personal.catalog.loans).toEqual([
      "personal",
      "catalog",
      "loans",
    ]);
    expect(queryKeys.personal.catalog.schedules).toEqual([
      "personal",
      "catalog",
      "schedules",
    ]);
    expect(queryKeys.personal.catalog.bankBillPayments).toEqual([
      "personal",
      "catalog",
      "bank-bill-payments",
    ]);
  });

  it("nests every catalog key under the personal invalidate prefix", () => {
    const leaves = [
      queryKeys.personal.catalog.banks,
      queryKeys.personal.catalog.funding,
      queryKeys.personal.catalog.categories,
      queryKeys.personal.catalog.ledgerCategoryTemplates,
      queryKeys.personal.catalog.tankTypes,
      queryKeys.personal.catalog.instruments,
      queryKeys.personal.catalog.positions,
      queryKeys.personal.catalog.loans,
      queryKeys.personal.catalog.schedules,
      queryKeys.personal.catalog.bankBillPayments,
    ];
    for (const key of leaves) {
      expect(key.slice(0, 1)).toEqual(queryKeys.personal.all);
      expect(key.slice(0, 2)).toEqual(queryKeys.personal.catalog.all);
    }
  });
});

describe("queryKeys.shared", () => {
  it("exposes a stable shared invalidate prefix", () => {
    expect(queryKeys.shared.all).toEqual(["shared"]);
  });

  it("builds ledger and portfolio keys with the container id last", () => {
    expect(queryKeys.shared.ledgers.all).toEqual(["shared", "ledgers"]);
    expect(queryKeys.shared.ledgers.list).toEqual([
      "shared",
      "ledgers",
      "list",
    ]);
    expect(queryKeys.shared.ledgers.expenses("L1")).toEqual([
      "shared",
      "ledgers",
      "expenses",
      "L1",
    ]);
    expect(queryKeys.shared.ledgers.expensesPreview("L1")).toEqual([
      "shared",
      "ledgers",
      "expenses",
      "L1",
      "preview",
    ]);
    expect(queryKeys.shared.ledgers.categories("L1")).toEqual([
      "shared",
      "ledgers",
      "categories",
      "L1",
    ]);
    expect(queryKeys.shared.ledgers.members("L1")).toEqual([
      "shared",
      "ledgers",
      "members",
      "L1",
    ]);
    expect(queryKeys.shared.ledgers.participants("L1")).toEqual([
      "shared",
      "ledgers",
      "participants",
      "L1",
    ]);
    expect(queryKeys.shared.portfolio.all).toEqual(["shared", "portfolio"]);
    expect(queryKeys.shared.portfolio.books).toEqual([
      "shared",
      "portfolio",
      "books",
    ]);
    expect(queryKeys.shared.portfolio.capitalEvents("B1")).toEqual([
      "shared",
      "portfolio",
      "capital-events",
      "B1",
    ]);
    expect(queryKeys.shared.portfolio.members("B1")).toEqual([
      "shared",
      "portfolio",
      "members",
      "B1",
    ]);
    expect(queryKeys.shared.portfolio.participants("B1")).toEqual([
      "shared",
      "portfolio",
      "participants",
      "B1",
    ]);
  });

  it("roots every shared leaf at 'shared' and never at 'personal'", () => {
    const leaves = [
      queryKeys.shared.ledgers.all,
      queryKeys.shared.ledgers.list,
      queryKeys.shared.ledgers.expenses("L1"),
      queryKeys.shared.ledgers.expensesPreview("L1"),
      queryKeys.shared.ledgers.categories("L1"),
      queryKeys.shared.ledgers.members("L1"),
      queryKeys.shared.ledgers.participants("L1"),
      queryKeys.shared.portfolio.all,
      queryKeys.shared.portfolio.books,
      queryKeys.shared.portfolio.capitalEvents("B1"),
      queryKeys.shared.portfolio.members("B1"),
      queryKeys.shared.portfolio.participants("B1"),
    ];
    for (const key of leaves) {
      expect(key[0]).toBe("shared");
      expect(key.slice(0, 1)).toEqual(queryKeys.shared.all);
      expect(key[0]).not.toBe(queryKeys.personal.all[0]);
    }
  });
});

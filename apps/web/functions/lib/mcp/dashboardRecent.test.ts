import { describe, expect, it } from "vitest";
import {
  investKindLabel,
  mapCashRows,
  mapInvestRows,
  parseRecentLimit,
} from "./dashboardRecent";

describe("parseRecentLimit", () => {
  it("defaults and validates", () => {
    expect(parseRecentLimit(null)).toBe(5);
    expect(parseRecentLimit("5")).toBe(5);
    expect(parseRecentLimit("0")).toBeNull();
    expect(parseRecentLimit("21")).toBeNull();
    expect(parseRecentLimit("5.5")).toBeNull();
  });
});

describe("mapCashRows / mapInvestRows", () => {
  it("maps cash defaults and funding info", () => {
    expect(
      mapCashRows([
        {
          id: "t1",
          date: "2026-01-01",
          amount: -10,
          currency: "",
          category_id: "c1",
          category_name: "餐飲",
          source_funding_id: "tank-cash",
          funding_name: "現金",
          description: null,
          kind: null,
        },
      ]),
    ).toEqual([
      {
        id: "t1",
        date: "2026-01-01",
        amount: -10,
        currency: "TWD",
        category_id: "c1",
        category_name: "餐飲",
        source_funding_id: "tank-cash",
        funding_name: "現金",
        description: null,
        kind: "cash",
      },
    ]);
  });

  it("maps invest labels, funding info, and skips deleted instrument label", () => {
    const rows = mapInvestRows([
      {
        id: "b1",
        date: "2026-02-01",
        amount: -100,
        currency: "TWD",
        kind: "buy",
        quantity: 2,
        source_funding_id: "tank-bank",
        funding_name: "薪轉戶",
        instrument_symbol: "AAA",
        instrument_name: "Alpha",
        instrument_deleted: 0,
      },
      {
        id: "b2",
        date: "2026-02-02",
        amount: -1,
        currency: "TWD",
        kind: "sell",
        quantity: null,
        instrument_symbol: "X",
        instrument_name: "Gone",
        instrument_deleted: 1,
      },
    ]);
    expect(rows[0].kind_label).toBe("買入");
    expect(rows[0].instrument_label).toBe("AAA Alpha");
    expect(rows[0].quantity).toBe(2);
    expect(rows[0].source_funding_id).toBe("tank-bank");
    expect(rows[0].funding_name).toBe("薪轉戶");
    expect(rows[1].instrument_label).toBeNull();
    expect(rows[1].source_funding_id).toBeNull();
    expect(rows[1].funding_name).toBeNull();
    expect(investKindLabel("dividend")).toBe("配息");
  });
});

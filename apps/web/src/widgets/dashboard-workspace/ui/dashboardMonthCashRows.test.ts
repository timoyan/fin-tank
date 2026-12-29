/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import type { Transaction } from "@/shared/model/finance/types";
import { buildDashboardMonthCashRows } from "./dashboardMonthCashRows";

const MONTH = "2026-11";

function storeTx(id: string, description: string): Transaction {
  return {
    id,
    date: `${MONTH}-10`,
    category_id: "c1",
    amount: -100,
    source_funding_id: "cash",
    dest_funding_id: null,
    description,
    currency: "TWD",
    exchange_rate: 1,
    updated_at: 1,
    is_deleted: 0,
    kind: "cash",
  };
}

describe("buildDashboardMonthCashRows", () => {
  it("merges stats/recent rows not yet in the store (e.g. MCP create)", () => {
    const cats = new Map([["c1", "餐飲"]]);
    const rows = buildDashboardMonthCashRows(
      MONTH,
      [storeTx("local-1", "本機已有")],
      [
        {
          id: "mcp-new",
          date: `${MONTH}-26`,
          amount: -50,
          currency: "TWD",
          category_id: "c1",
          category_name: "餐飲",
          description: "助理記帳",
        },
      ],
      cats,
    );
    expect(rows.map((r) => r.id)).toEqual(["mcp-new", "local-1"]);
    expect(rows.find((r) => r.id === "mcp-new")?.summary).toBe("助理記帳");
  });

  it("still lists full month from store when recent is empty", () => {
    const cats = new Map<string, string>();
    const rows = buildDashboardMonthCashRows(
      MONTH,
      [storeTx("a", "A"), storeTx("b", "B")],
      [],
      cats,
    );
    expect(rows).toHaveLength(2);
  });

  it("overwrites same-id store row from stats/recent (server-fresher summary)", () => {
    const cats = new Map([["c1", "餐飲"]]);
    const rows = buildDashboardMonthCashRows(
      MONTH,
      [storeTx("shared", "本機舊摘要")],
      [
        {
          id: "shared",
          date: `${MONTH}-10`,
          amount: -100,
          currency: "TWD",
          category_id: "c1",
          category_name: "餐飲",
          description: "伺服器較新",
          kind: "cash",
        },
      ],
      cats,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.summary).toBe("伺服器較新");
  });

  it("skips non-cash kind on recent strip", () => {
    const cats = new Map<string, string>();
    const rows = buildDashboardMonthCashRows(
      MONTH,
      [],
      [
        {
          id: "inv",
          date: `${MONTH}-05`,
          amount: -1000,
          currency: "TWD",
          kind: "buy",
        },
      ],
      cats,
    );
    expect(rows).toHaveLength(0);
  });
});

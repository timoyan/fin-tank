import { describe, expect, it } from "vitest";
import type { Transaction } from "@/shared/model/finance/types";
import {
  buildDashboardActivityRows,
  filterDashboardActivityRows,
} from "./dashboardActivityRows";

function makeTx(over: Partial<Transaction> & { id: string }): Transaction {
  return {
    date: "2026-12-10",
    category_id: "c-food",
    amount: -150,
    source_funding_id: "tank-cash",
    dest_funding_id: null,
    description: "Lunch",
    currency: "TWD",
    exchange_rate: 1,
    updated_at: 1,
    is_deleted: 0,
    kind: "cash",
    ...over,
  };
}

describe("buildDashboardActivityRows", () => {
  const categoryName = new Map([
    ["c-food", "餐飲"],
    ["c-salary", "薪資"],
  ]);
  const tankNameMap = new Map([
    ["tank-cash", "現金"],
    ["tank-bank", "銀行"],
  ]);

  it("unifies local store cash, recent cash, store invest, and recent invest rows for the current month", () => {
    const rows = buildDashboardActivityRows({
      monthKey: "2026-12",
      transactions: [
        makeTx({
          id: "t-exp",
          date: "2026-12-10",
          amount: -200,
          description: "Dinner",
        }),
        makeTx({
          id: "t-inc",
          date: "2026-12-09",
          category_id: "c-salary",
          amount: 50000,
          source_funding_id: "tank-bank",
          description: "Salary",
        }),
        makeTx({
          id: "t-inv",
          date: "2026-12-08",
          kind: "buy",
          amount: -10000,
          description: "Buy 0050",
        }),
        makeTx({
          id: "t-old",
          date: "2026-11-30",
          amount: -999,
        }),
        makeTx({
          id: "t-del",
          date: "2026-12-12",
          is_deleted: 1,
        }),
      ],
      recentCashTx: [
        {
          id: "t-exp",
          date: "2026-12-10",
          amount: -220,
          currency: "TWD",
          category_id: "c-food",
          category_name: "餐飲",
          description: "Dinner updated",
          kind: "cash",
        },
        {
          id: "t-mcp",
          date: "2026-12-11",
          amount: -80,
          currency: "TWD",
          category_id: null,
          category_name: null,
          source_funding_id: "tank-remote",
          funding_name: "遠端水箱",
          description: null,
          kind: "cash",
        },
      ],
      recentInvestTx: [
        {
          id: "inv-api",
          date: "2026-12-12",
          kindLabel: "買入",
          instrumentLabel: "2330 TSMC",
          quantity: 10,
          amount: -6000,
          currency: "TWD",
          source_funding_id: "tank-bank",
        },
      ],
      categoryName,
      tankNameMap,
      uncategorizedLabel: "Uncategorized",
      investLabel: "Investment",
    });

    expect(rows.map((r) => r.id)).toEqual([
      "inv-api",
      "t-mcp",
      "t-exp",
      "t-inc",
      "t-inv",
    ]);

    // Deduplicated row keeps updated API amount/summary while preserving local tankLabel
    const updatedExp = rows.find((r) => r.id === "t-exp");
    expect(updatedExp?.amount).toBe(-220);
    expect(updatedExp?.summary).toBe("Dinner updated");
    expect(updatedExp?.tankLabel).toBe("現金");
    expect(updatedExp?.categoryLabel).toBe("餐飲");

    // Server-only row resolves funding_name even when tank isn't in local tankNameMap
    const mcp = rows.find((r) => r.id === "t-mcp");
    expect(mcp?.summary).toBe("Uncategorized");
    expect(mcp?.categoryLabel).toBe("Uncategorized");
    expect(mcp?.tankLabel).toBe("遠端水箱");

    // API invest row resolves source_funding_id through tankNameMap
    const invApi = rows.find((r) => r.id === "inv-api");
    expect(invApi?.summary).toBe("買入 2330 TSMC");
    expect(invApi?.categoryLabel).toBe("買入");
    expect(invApi?.tankLabel).toBe("銀行");
    expect(invApi?.filterKind).toBe("invest");

    // Filter tabs
    expect(filterDashboardActivityRows(rows, "all")).toHaveLength(5);
    expect(
      filterDashboardActivityRows(rows, "expense").map((r) => r.id),
    ).toEqual(["t-mcp", "t-exp"]);
    expect(
      filterDashboardActivityRows(rows, "income").map((r) => r.id),
    ).toEqual(["t-inc"]);
    expect(
      filterDashboardActivityRows(rows, "invest").map((r) => r.id),
    ).toEqual(["inv-api", "t-inv"]);
  });
});

import { describe, expect, it } from "vitest";
import type {
  CategoryItem,
  FundingLocation,
  Transaction,
} from "@/shared/model/finance/types";
import {
  filterCommands,
  PALETTE_COMMANDS,
  searchTransactions,
} from "./commands";

const CATEGORIES: CategoryItem[] = [
  {
    id: "cat-food",
    group_id: "g-exp",
    name: "餐飲",
    type: "expense",
    updated_at: 1,
    is_deleted: 0,
  },
  {
    id: "cat-salary",
    group_id: "g-inc",
    name: "薪資",
    type: "income",
    updated_at: 1,
    is_deleted: 0,
  },
];

const TANKS: FundingLocation[] = [
  {
    id: "tank-cash",
    name: "現金錢包",
    kind: "cash",
    bank_id: null,
    currency: "TWD",
    balance: 1000,
    can_pay: 1,
    updated_at: 1,
    is_deleted: 0,
  },
  {
    id: "tank-bank",
    name: "玉山活存",
    kind: "bank_account",
    bank_id: "b1",
    currency: "TWD",
    balance: 50000,
    can_pay: 1,
    updated_at: 1,
    is_deleted: 0,
  },
];

function makeTx(patch: Partial<Transaction>): Transaction {
  return {
    id: "tx-default",
    date: "2026-12-01",
    category_id: "cat-food",
    amount: -120,
    source_funding_id: "tank-cash",
    dest_funding_id: null,
    description: "午餐",
    currency: "TWD",
    exchange_rate: 1,
    updated_at: 100,
    is_deleted: 0,
    ...patch,
  };
}

describe("filterCommands", () => {
  it("returns all 14 commands (10 nav + 4 action) when query is blank", () => {
    expect(filterCommands(PALETTE_COMMANDS, "")).toHaveLength(14);
    expect(filterCommands(PALETTE_COMMANDS, "   ")).toHaveLength(14);
    expect(
      PALETTE_COMMANDS.filter((c) => c.group === "navigation"),
    ).toHaveLength(10);
    expect(PALETTE_COMMANDS.filter((c) => c.group === "action")).toHaveLength(
      4,
    );
  });

  it("matches title, subtitle, group label, and keywords case-insensitively", () => {
    expect(filterCommands(PALETTE_COMMANDS, "匯率").map((c) => c.id)).toContain(
      "act-rates",
    );
    expect(filterCommands(PALETTE_COMMANDS, "FIRE").map((c) => c.id)).toContain(
      "nav-retirement",
    );
    expect(
      filterCommands(PALETTE_COMMANDS, "settingstab=tanks").map((c) => c.id),
    ).toContain("nav-settings-tanks");
    expect(filterCommands(PALETTE_COMMANDS, "導覽")).toHaveLength(10);
    expect(filterCommands(PALETTE_COMMANDS, "動作")).toHaveLength(4);
    expect(filterCommands(PALETTE_COMMANDS, "完全不存在的指令")).toHaveLength(
      0,
    );
  });

  it("opens the assistant as 聊聊 and does not keep 問帳 as a search alias", () => {
    const chat = PALETTE_COMMANDS.find((c) => c.id === "act-chat");
    expect(chat?.title).toBe("開啟聊聊");
    expect(chat?.subtitle).toContain("聊聊");
    expect(JSON.stringify(chat)).not.toContain("問帳");
    expect(filterCommands(PALETTE_COMMANDS, "聊聊").map((c) => c.id)).toContain(
      "act-chat",
    );
    expect(filterCommands(PALETTE_COMMANDS, "問帳")).toHaveLength(0);
  });
});

describe("searchTransactions", () => {
  it("returns empty array for blank query", () => {
    const txs = [makeTx({ id: "tx-1" })];
    expect(searchTransactions(txs, CATEGORIES, TANKS, "")).toEqual([]);
    expect(searchTransactions(txs, CATEGORIES, TANKS, "   ")).toEqual([]);
  });

  it("excludes soft-deleted transactions", () => {
    const txs = [
      makeTx({ id: "tx-active", description: "咖啡" }),
      makeTx({ id: "tx-deleted", description: "咖啡", is_deleted: 1 }),
    ];
    const results = searchTransactions(txs, CATEGORIES, TANKS, "咖啡");
    expect(results.map((r) => r.id)).toEqual(["tx-active"]);
  });

  it("matches description, category, tank, date, and amount case-insensitively", () => {
    const txs = [
      makeTx({
        id: "tx-desc",
        description: "Blue Bottle Coffee",
        date: "2026-12-02",
        amount: -250,
      }),
      makeTx({
        id: "tx-cat",
        description: null,
        category_id: "cat-salary",
        source_funding_id: "tank-bank",
        date: "2026-12-05",
        amount: 60000,
      }),
    ];

    expect(
      searchTransactions(txs, CATEGORIES, TANKS, "bottle").map((r) => r.id),
    ).toEqual(["tx-desc"]);
    expect(
      searchTransactions(txs, CATEGORIES, TANKS, "薪資").map((r) => r.id),
    ).toEqual(["tx-cat"]);
    expect(
      searchTransactions(txs, CATEGORIES, TANKS, "玉山活存").map((r) => r.id),
    ).toEqual(["tx-cat"]);
    expect(
      searchTransactions(txs, CATEGORIES, TANKS, "2026-12-02").map((r) => r.id),
    ).toEqual(["tx-desc"]);
    expect(
      searchTransactions(txs, CATEGORIES, TANKS, "60000").map((r) => r.id),
    ).toEqual(["tx-cat"]);
    expect(
      searchTransactions(txs, CATEGORIES, TANKS, "250").map((r) => r.id),
    ).toEqual(["tx-desc"]);
  });

  it("falls back to category name when description is empty", () => {
    const txs = [
      makeTx({
        id: "tx-empty-desc",
        description: "   ",
        category_id: "cat-food",
      }),
      makeTx({
        id: "tx-unknown-cat",
        description: "",
        category_id: "cat-missing",
        source_funding_id: "tank-cash",
      }),
    ];
    expect(searchTransactions(txs, CATEGORIES, TANKS, "餐飲")[0]?.title).toBe(
      "餐飲",
    );
    expect(
      searchTransactions(txs, CATEGORIES, TANKS, "現金錢包").find(
        (r) => r.id === "tx-unknown-cat",
      )?.title,
    ).toBe("未命名流水");
  });

  it("sorts by date desc then updated_at desc and caps at 8 results", () => {
    const txs = Array.from({ length: 12 }, (_, i) =>
      makeTx({
        id: `tx-${i}`,
        description: "測試咖啡",
        date: `2026-11-${String(10 + i).padStart(2, "0")}`,
        updated_at: i * 10,
      }),
    );
    txs.push(
      makeTx({
        id: "tx-tie-new",
        description: "測試咖啡",
        date: "2026-11-21",
        updated_at: 9999,
      }),
    );

    const results = searchTransactions(txs, CATEGORIES, TANKS, "測試咖啡");
    expect(results).toHaveLength(8);
    expect(results[0]?.id).toBe("tx-tie-new");
    expect(results[1]?.id).toBe("tx-11");
  });
});

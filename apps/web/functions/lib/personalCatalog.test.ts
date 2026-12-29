/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import {
  type CatalogCategory,
  listBanks,
  listCategoryCatalog,
  listFundingLocations,
  listLedgerCategoryTemplates,
  listTankTypes,
  toCatalogBank,
  toCatalogCategory,
  toCatalogFundingKind,
  toCatalogFundingLocation,
  toCatalogGroup,
  toCatalogLedgerCategoryTemplate,
  toCatalogTankType,
} from "./personalCatalog";

type Row = Record<string, unknown>;

/** Minimal D1 stub: records SQL + bindings, replays queued result sets. */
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

describe("personalCatalog row mapping", () => {
  it("maps a bank row and keeps a null statement day", () => {
    expect(
      toCatalogBank({
        id: "bank_ctbc",
        name: "中國信託",
        typical_statement_day: 15,
        updated_at: 1758700000000,
        is_deleted: 0,
      }),
    ).toEqual({
      id: "bank_ctbc",
      name: "中國信託",
      typical_statement_day: 15,
      updated_at: 1758700000000,
      is_deleted: 0,
    });
    expect(
      toCatalogBank({ id: "b", name: "n", typical_statement_day: null })
        .typical_statement_day,
    ).toBeNull();
  });

  it("normalizes funding kind, nullable columns, and can_pay to 0|1", () => {
    expect(toCatalogFundingKind("credit_card")).toBe("credit_card");
    expect(toCatalogFundingKind("unknown")).toBe("other");

    expect(
      toCatalogFundingLocation({
        id: "fl_cash",
        name: "現金",
        kind: "cash",
        bank_id: null,
        currency: null,
        balance: "3200.5",
        card_last4: "",
        can_pay: 1,
        updated_at: 1758600000000,
        is_deleted: 0,
      }),
    ).toEqual({
      id: "fl_cash",
      name: "現金",
      kind: "cash",
      bank_id: null,
      currency: "TWD",
      balance: 3200.5,
      card_last4: null,
      can_pay: 1,
      updated_at: 1758600000000,
      is_deleted: 0,
    });
  });

  it("maps groups, categories, and tank types with 0|1 flags", () => {
    expect(
      toCatalogGroup({ id: "g", name: "飲食", updated_at: 1, is_deleted: 1 }),
    ).toEqual({ id: "g", name: "飲食", updated_at: 1, is_deleted: 1 });

    expect(
      toCatalogCategory({
        id: "c",
        group_id: "g",
        name: "午餐",
        type: "weird",
        updated_at: 1,
        is_deleted: 0,
      }).type,
    ).toBe("expense");

    expect(
      toCatalogTankType({
        id: "credit_card",
        name: "",
        classification: "liability",
        can_payoff: 1,
        can_use_for_investment: 0,
        updated_at: 2,
        is_deleted: 0,
      }),
    ).toEqual({
      id: "credit_card",
      name: "credit_card",
      classification: "liability",
      can_payoff: 1,
      can_use_for_investment: 0,
      updated_at: 2,
      is_deleted: 0,
    });
  });
});

describe("personalCatalog list helpers", () => {
  it("listBanks filters by user, includes tombstones, orders by name", async () => {
    const { db, statements } = fakeDb([
      [
        {
          id: "b1",
          name: "A",
          typical_statement_day: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "b2",
          name: "B",
          typical_statement_day: null,
          updated_at: 2,
          is_deleted: 1,
        },
      ],
    ]);
    const banks = await listBanks(db, "u1");

    expect(statements[0].params).toEqual(["u1"]);
    expect(statements[0].sql).toContain("WHERE user_id = ?");
    expect(statements[0].sql).toContain("ORDER BY name COLLATE NOCASE");
    expect(statements[0].sql).not.toContain("is_deleted = 0");
    expect(banks.map((b) => b.id)).toEqual(["b1", "b2"]);
    expect(banks[1].is_deleted).toBe(1);
  });

  it("listFundingLocations selects the materialized balance without a tx scan", async () => {
    const { db, statements } = fakeDb([
      [
        {
          id: "f1",
          name: "活存",
          kind: "bank_account",
          bank_id: "b1",
          currency: "TWD",
          balance: 128450.5,
          card_last4: null,
          can_pay: 1,
          updated_at: 3,
          is_deleted: 0,
        },
      ],
    ]);
    const rows = await listFundingLocations(db, "u1");

    expect(statements[0].sql).toContain("FROM funding_locations");
    expect(statements[0].sql).not.toContain("transactions");
    expect(rows[0].balance).toBe(128450.5);
  });

  it("listCategoryCatalog returns both collections from two statements", async () => {
    const { db, statements } = fakeDb([
      [{ id: "g1", name: "飲食", updated_at: 1, is_deleted: 0 }],
      [
        {
          id: "c1",
          group_id: "g1",
          name: "午餐",
          type: "expense",
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "c2",
          group_id: "g_gone",
          name: "舊科目",
          type: "income",
          updated_at: 1,
          is_deleted: 1,
        },
      ],
    ]);
    const data = await listCategoryCatalog(db, "u1");

    expect(statements).toHaveLength(2);
    expect(statements[1].sql).toContain(
      "ORDER BY g.name COLLATE NOCASE, c.name COLLATE NOCASE",
    );
    expect(data.groups.map((g) => g.id)).toEqual(["g1"]);
    expect(data.categories.map((c: CatalogCategory) => c.id)).toEqual([
      "c1",
      "c2",
    ]);
    expect(data.categories[1].is_deleted).toBe(1);
  });

  it("listTankTypes returns persisted rows only (no synthesized defaults)", async () => {
    const { db } = fakeDb([[]]);
    expect(await listTankTypes(db, "u1")).toEqual([]);
  });

  it("listLedgerCategoryTemplates parses names_json and keeps tombstones", async () => {
    const { db, statements } = fakeDb([
      [
        {
          id: "tpl1",
          name: "出差",
          names_json: '["交通","餐飲"]',
          updated_at: 2,
          is_deleted: 0,
        },
        {
          id: "tpl_gone",
          name: "舊",
          names_json: "not-json",
          updated_at: 1,
          is_deleted: 1,
        },
      ],
    ]);
    const rows = await listLedgerCategoryTemplates(db, "u1");
    expect(statements[0].sql).toContain("FROM ledger_category_templates");
    expect(rows).toEqual([
      {
        id: "tpl1",
        name: "出差",
        names: ["交通", "餐飲"],
        updated_at: 2,
        is_deleted: 0,
      },
      {
        id: "tpl_gone",
        name: "舊",
        names: [],
        updated_at: 1,
        is_deleted: 1,
      },
    ]);
    expect(
      toCatalogLedgerCategoryTemplate({
        id: "x",
        name: "y",
        names: ["a"],
        updated_at: 3,
        is_deleted: 0,
      }).names,
    ).toEqual(["a"]);
  });
});

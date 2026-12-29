import { describe, expect, it } from "vitest";
import {
  DEFAULT_STATE,
  mergePersistedState,
  partializeFinancePersist,
} from "@/shared/model/finance/persistMerge";

describe("mergePersistedState", () => {
  it("returns initial when persisted is nullish", () => {
    expect(mergePersistedState(null, DEFAULT_STATE)).toBe(DEFAULT_STATE);
    expect(mergePersistedState(undefined, DEFAULT_STATE)).toBe(DEFAULT_STATE);
  });

  it("drops transactions with trip_id", () => {
    const merged = mergePersistedState(
      {
        transactions: [
          {
            id: "keep",
            date: "2026-01-01",
            amount: 10,
            category_id: "c1",
            tank_id: "t1",
            description: "ok",
            kind: "cash",
          },
          {
            id: "drop",
            date: "2026-01-02",
            amount: 1,
            category_id: "c1",
            tank_id: "t1",
            description: "legacy trip",
            trip_id: "oldtrip",
            kind: "cash",
          },
        ],
      },
      DEFAULT_STATE,
    );
    expect(merged.transactions.map((t) => t.id)).toEqual(["keep"]);
  });

  it("migrates trips* keys to ledgers*", () => {
    const merged = mergePersistedState(
      {
        trips: [
          {
            id: "trip1",
            name: "沖繩",
            start_date: "2026-01-01",
            status: "settled",
            user_id: "owner1",
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        tripCategories: [
          { id: "food", name: "餐飲", updated_at: 1, is_deleted: 0 },
        ],
        tripExpenses: [],
        tripMembers: [],
      },
      DEFAULT_STATE,
    );
    expect(merged.ledgers).toHaveLength(1);
    expect(merged.ledgers[0].id).toBe("trip1");
    expect(merged.ledgers[0].status).toBe("closed");
    expect(merged.ledgers[0].owner_user_id).toBe("owner1");
    expect(merged.ledgerCategories.length).toBeGreaterThan(0);
    expect(merged.ledgerCategories.every((c) => c.ledger_id === "trip1")).toBe(
      true,
    );
  });

  it("seeds default ledger categories when ledgers exist but categories empty", () => {
    const merged = mergePersistedState(
      {
        ledgers: [
          {
            id: "led1",
            name: "帳本",
            start_date: "2026-01-01",
            status: "open",
            sharing_paused: 0,
            sharing_paused_at: null,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        ledgerCategories: [],
      },
      DEFAULT_STATE,
    );
    expect(merged.ledgerCategories.length).toBeGreaterThan(0);
    expect(merged.ledgerCategories.every((c) => c.ledger_id === "led1")).toBe(
      true,
    );
  });

  it("loads fundingLocations and ignores persisted tanks", () => {
    const merged = mergePersistedState(
      {
        tanks: [
          {
            id: "t1",
            name: "活存",
            type: "asset",
            currency: "TWD",
            updated_at: 1,
            is_deleted: 0,
          },
          {
            id: "t2",
            name: "卡",
            type: "liability",
            currency: "TWD",
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        fundingLocations: [
          {
            id: "t1",
            name: "活存",
            kind: "cash",
            bank_id: null,
            currency: "TWD",
            balance: 0,
            can_pay: 1,
            updated_at: 1,
            is_deleted: 0,
          },
          {
            id: "t2",
            name: "卡",
            kind: "credit_card",
            bank_id: null,
            currency: "TWD",
            balance: 0,
            can_pay: 1,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      },
      DEFAULT_STATE,
    );
    expect(merged.fundingLocations.find((f) => f.id === "t1")?.kind).toBe(
      "cash",
    );
    expect(merged.fundingLocations.find((f) => f.id === "t2")?.kind).toBe(
      "credit_card",
    );
    expect(merged.fundingLocations.some((f) => f.id === "t1")).toBe(true);
    expect("tanks" in merged).toBe(false);
    expect(merged.tankTypes.some((d) => d.id === "cash")).toBe(true);
  });

  it("migrates v0 nested categories to groups + items", () => {
    const merged = mergePersistedState(
      {
        categories: [
          {
            group: "收入",
            items: ["月薪", "額外收入"],
          },
        ],
      },
      DEFAULT_STATE,
    );
    expect(merged.groups.length).toBe(1);
    expect(merged.groups[0].name).toBe("收入");
    expect(merged.categories).toHaveLength(2);
    expect(
      merged.categories.every((c) => c.group_id === merged.groups[0].id),
    ).toBe(true);
    expect(merged.categories.find((c) => c.name === "月薪")?.type).toBe(
      "income",
    );
  });

  it("discards bankStatementProfiles without creating banks", () => {
    const merged = mergePersistedState(
      {
        bankStatementProfiles: [
          {
            id: "ghost",
            name: "幽靈銀行",
            rules_text: "old",
            hints_json: "{}",
            updated_at: 9,
            is_deleted: 0,
          },
        ],
      },
      DEFAULT_STATE,
    );
    expect(merged.banks).toEqual([]);
    expect(merged).not.toHaveProperty("bankStatementProfiles");
  });

  it("does not rewrite banks from leftover profiles or persist the cathay flag", () => {
    const merged = mergePersistedState(
      {
        banks: [
          {
            id: "b1",
            name: "中信",
            typical_statement_day: null,
            statement_rules_text: "old rules",
            statement_hints_json: "{}",
            updated_at: 10,
            is_deleted: 0,
          },
        ],
        bankStatementProfiles: [
          {
            id: "b1",
            name: "中信改名",
            rules_text: "newer",
            hints_json: "{}",
            updated_at: 99,
            is_deleted: 0,
          },
        ],
        cathayDropRulesCarriedForward: true,
      },
      DEFAULT_STATE,
    );
    expect(merged.banks).toHaveLength(1);
    expect(merged.banks[0].id).toBe("b1");
    expect(merged.banks[0].name).toBe("中信");
    expect(merged.banks[0].typical_statement_day).toBeNull();
    expect(merged.banks[0]).not.toHaveProperty("statement_rules_text");
    expect(merged.banks[0]).not.toHaveProperty("statement_hints_json");
    expect(merged).not.toHaveProperty("cathayDropRulesCarriedForward");
    expect(merged).not.toHaveProperty("bankStatementProfiles");
  });

  it("resets a far-future last_sync_time instead of sticking new writes", () => {
    const merged = mergePersistedState(
      { last_sync_time: Date.now() + 24 * 60 * 60 * 1000 },
      DEFAULT_STATE,
    );
    expect(merged.last_sync_time).toBe(0);
  });

  it("backfills newly added default currency keys into persisted rates while keeping saved overrides", () => {
    const merged = mergePersistedState(
      {
        rates: {
          rates: { TWD: 1, USD: 0.031 },
          updated_at: 12345,
        },
      },
      DEFAULT_STATE,
    );
    expect(merged.rates.updated_at).toBe(12345);
    expect(merged.rates.rates.USD).toBe(0.031);
    expect(merged.rates.rates.CAD).toBe(DEFAULT_STATE.rates.rates.CAD);
  });
});

describe("partializeFinancePersist", () => {
  it("keeps sync meta／rates and drops synced entity rows", () => {
    const slim = partializeFinancePersist({
      ...DEFAULT_STATE,
      last_sync_time: 1000,
      sync_cursor: "c1",
      sync_domain_versions: { funding: 900 },
      rates: { rates: { TWD: 1, USD: 0.03 }, updated_at: 50 },
      banks: [
        {
          id: "old",
          name: "舊",
          typical_statement_day: null,
          updated_at: 500,
          is_deleted: 0,
        },
        {
          id: "dirty",
          name: "新",
          typical_statement_day: null,
          updated_at: 1500,
          is_deleted: 0,
        },
      ],
      fundingLocations: [
        {
          id: "f1",
          name: "活存",
          kind: "cash",
          bank_id: null,
          balance: 0,
          currency: "TWD",
          can_pay: 1,
          updated_at: 1000,
          is_deleted: 0,
        },
      ],
    });
    expect(slim.last_sync_time).toBe(1000);
    expect(slim.sync_cursor).toBe("c1");
    expect(slim.sync_domain_versions).toEqual({ funding: 900 });
    expect(slim.rates?.updated_at).toBe(50);
    expect(slim.banks?.map((b) => b.id)).toEqual(["dirty"]);
    expect(slim.fundingLocations).toBeUndefined();
  });

  it("omits empty dirty arrays so hydrate uses defaults", () => {
    const slim = partializeFinancePersist({
      ...DEFAULT_STATE,
      last_sync_time: 2000,
      banks: [
        {
          id: "synced",
          name: "X",
          typical_statement_day: null,
          updated_at: 2000,
          is_deleted: 0,
        },
      ],
    });
    expect(slim.banks).toBeUndefined();
  });
});

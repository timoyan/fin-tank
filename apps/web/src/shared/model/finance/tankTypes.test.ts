import { describe, expect, it } from "vitest";
import {
  canPayoffTank,
  canUseForInvestment,
  countTanksUsingType,
  DEFAULT_TANK_TYPES,
  findTanksByCardLast4,
  groupActiveTanksByType,
  isAssetClassification,
  isCashTank,
  isCreditCardTank,
  isLiabilityClassification,
  matchTankByCardLast4,
  mergeTankTypesWithDefaults,
  normalizeTank,
  normalizeTankType,
  normalizeTankTypeDef,
  normalizeTankTypeId,
  resolveTankTypeDef,
  tankTypeLabel,
} from "@/shared/model/finance/tankTypes";
import type { Tank, TankTypeDefinition } from "@/shared/model/finance/types";

function makeTank(overrides: Partial<Tank> & Pick<Tank, "id" | "type">): Tank {
  return {
    name: overrides.name ?? overrides.id,
    balance: 0,
    currency: "TWD",
    updated_at: 1,
    is_deleted: 0,
    ...overrides,
  };
}

function makeType(
  overrides: Partial<TankTypeDefinition> & Pick<TankTypeDefinition, "id">,
): TankTypeDefinition {
  return normalizeTankTypeDef({
    name: overrides.name ?? overrides.id,
    classification: "asset",
    can_payoff: 0,
    can_use_for_investment: 0,
    updated_at: 10,
    is_deleted: 0,
    ...overrides,
  });
}

describe("tankTypes", () => {
  describe("DEFAULT_TANK_TYPES", () => {
    it("seeds cash (asset, invest OK) and credit_card (liability, payoff OK)", () => {
      expect(DEFAULT_TANK_TYPES.map((t) => t.id)).toEqual([
        "cash",
        "credit_card",
      ]);
      const cash = DEFAULT_TANK_TYPES.find((t) => t.id === "cash");
      const card = DEFAULT_TANK_TYPES.find((t) => t.id === "credit_card");
      expect(cash).toBeDefined();
      expect(card).toBeDefined();
      expect(cash?.classification).toBe("asset");
      expect(cash?.can_payoff).toBe(0);
      expect(cash?.can_use_for_investment).toBe(1);
      expect(card?.classification).toBe("liability");
      expect(card?.can_payoff).toBe(1);
      expect(card?.can_use_for_investment).toBe(0);
    });
  });

  describe("normalizeTankTypeId / normalizeTankType", () => {
    it("maps legacy asset/liability and empty values to defaults", () => {
      expect(normalizeTankTypeId(undefined)).toBe("cash");
      expect(normalizeTankTypeId(null)).toBe("cash");
      expect(normalizeTankTypeId("")).toBe("cash");
      expect(normalizeTankTypeId("asset")).toBe("cash");
      expect(normalizeTankTypeId("liability")).toBe("credit_card");
    });

    it("passes through known and custom type ids", () => {
      expect(normalizeTankTypeId("cash")).toBe("cash");
      expect(normalizeTankTypeId("credit_card")).toBe("credit_card");
      expect(normalizeTankTypeId("savings")).toBe("savings");
    });

    it("normalizeTankType aliases normalizeTankTypeId", () => {
      expect(normalizeTankType("asset")).toBe("cash");
      expect(normalizeTankType("liability")).toBe("credit_card");
    });
  });

  describe("normalizeTank", () => {
    it("rewrites legacy type strings on the tank", () => {
      expect(normalizeTank(makeTank({ id: "t1", type: "asset" })).type).toBe(
        "cash",
      );
      expect(
        normalizeTank(makeTank({ id: "t2", type: "liability" })).type,
      ).toBe("credit_card");
      expect(normalizeTank(makeTank({ id: "t3", type: "savings" })).type).toBe(
        "savings",
      );
    });

    it("normalizes card_last4 to four digits", () => {
      expect(
        normalizeTank(
          makeTank({ id: "c1", type: "credit_card", card_last4: "6126" }),
        ).card_last4,
      ).toBe("6126");
      expect(
        normalizeTank(
          makeTank({ id: "c2", type: "credit_card", card_last4: "****6126" }),
        ).card_last4,
      ).toBe("6126");
      expect(
        normalizeTank(
          makeTank({ id: "c3", type: "credit_card", card_last4: "12" }),
        ).card_last4,
      ).toBeNull();
    });
  });

  describe("matchTankByCardLast4", () => {
    it("returns the unique active tank for a last4", () => {
      const tanks = [
        makeTank({
          id: "a",
          type: "credit_card",
          card_last4: "6126",
          name: "Cube",
        }),
        makeTank({
          id: "b",
          type: "credit_card",
          card_last4: "7553",
          name: "EVA",
        }),
        makeTank({
          id: "gone",
          type: "credit_card",
          card_last4: "6126",
          is_deleted: 1,
        }),
      ];
      expect(matchTankByCardLast4(tanks, "6126")?.name).toBe("Cube");
      expect(matchTankByCardLast4(tanks, "9999")).toBeNull();
    });

    it("returns null when multiple tanks share the same last4", () => {
      const tanks = [
        makeTank({ id: "a", type: "credit_card", card_last4: "1111" }),
        makeTank({ id: "b", type: "credit_card", card_last4: "1111" }),
      ];
      expect(matchTankByCardLast4(tanks, "1111")).toBeNull();
      expect(findTanksByCardLast4(tanks, "1111")).toHaveLength(2);
    });
  });

  describe("normalizeTankTypeDef", () => {
    it("fills name from id and coerces flags / classification", () => {
      const def = normalizeTankTypeDef({
        id: "loan",
        can_payoff: 1,
        can_use_for_investment: 0,
        classification: "liability",
        updated_at: 42,
      });
      expect(def).toMatchObject({
        id: "loan",
        name: "loan",
        classification: "liability",
        can_payoff: 1,
        can_use_for_investment: 0,
        updated_at: 42,
        is_deleted: 0,
      });
    });

    it("defaults unknown classification to asset and truthy flags to 1", () => {
      const def = normalizeTankTypeDef({
        id: "broker",
        name: "券商帳戶",
        // @ts-expect-error intentional invalid classification
        classification: "other",
        can_payoff: 2,
        can_use_for_investment: true as unknown as number,
        is_deleted: 1,
      });
      expect(def.classification).toBe("asset");
      expect(def.can_payoff).toBe(1);
      expect(def.can_use_for_investment).toBe(1);
      expect(def.is_deleted).toBe(1);
      expect(def.name).toBe("券商帳戶");
      expect(def.updated_at).toBeGreaterThan(0);
    });
  });

  describe("mergeTankTypesWithDefaults", () => {
    it("returns defaults when existing is empty", () => {
      expect(mergeTankTypesWithDefaults(undefined).map((t) => t.id)).toEqual([
        "cash",
        "credit_card",
      ]);
      expect(mergeTankTypesWithDefaults(null).map((t) => t.id)).toEqual([
        "cash",
        "credit_card",
      ]);
      expect(mergeTankTypesWithDefaults([]).map((t) => t.id)).toEqual([
        "cash",
        "credit_card",
      ]);
    });

    it("keeps newer existing defs and appends custom types", () => {
      const merged = mergeTankTypesWithDefaults([
        {
          id: "cash",
          name: "自訂現金",
          classification: "asset",
          can_payoff: 0,
          can_use_for_investment: 1,
          updated_at: 999,
          is_deleted: 0,
        },
        makeType({
          id: "savings",
          name: "儲蓄",
          can_use_for_investment: 1,
          updated_at: 50,
        }),
      ]);
      expect(merged.find((t) => t.id === "cash")?.name).toBe("自訂現金");
      expect(merged.some((t) => t.id === "credit_card")).toBe(true);
      expect(merged.find((t) => t.id === "savings")?.name).toBe("儲蓄");
    });

    it("keeps the newer def when the same id appears twice", () => {
      const merged = mergeTankTypesWithDefaults([
        {
          id: "cash",
          name: "較新現金",
          classification: "asset",
          can_payoff: 0,
          can_use_for_investment: 1,
          updated_at: 100,
          is_deleted: 0,
        },
        {
          id: "cash",
          name: "較舊現金",
          classification: "asset",
          can_payoff: 0,
          can_use_for_investment: 1,
          updated_at: 50,
          is_deleted: 0,
        },
      ]);
      expect(merged.find((t) => t.id === "cash")?.name).toBe("較新現金");
    });

    it("treats missing/zero updated_at as now so it can replace seeds", () => {
      const merged = mergeTankTypesWithDefaults([
        {
          id: "cash",
          name: "補時間戳的現金",
          classification: "asset",
          can_payoff: 0,
          can_use_for_investment: 1,
          updated_at: 0,
          is_deleted: 0,
        },
      ]);
      expect(merged.find((t) => t.id === "cash")?.name).toBe("補時間戳的現金");
    });
  });

  describe("resolveTankTypeDef / tankTypeLabel", () => {
    const types = mergeTankTypesWithDefaults([
      makeType({
        id: "savings",
        name: "儲蓄",
        can_use_for_investment: 1,
        updated_at: 20,
      }),
      makeType({
        id: "gone",
        name: "已刪",
        is_deleted: 1,
        updated_at: 20,
      }),
    ]);

    it("resolves by id, normalizes legacy ids, and skips deleted", () => {
      expect(resolveTankTypeDef("savings", types).name).toBe("儲蓄");
      expect(resolveTankTypeDef("asset", types).id).toBe("cash");
      expect(resolveTankTypeDef("gone", types).id).toBe("cash");
      expect(resolveTankTypeDef("unknown", types).id).toBe("cash");
      expect(resolveTankTypeDef(null, types).id).toBe("cash");
    });

    it("falls back to DEFAULT_TANK_TYPES when list is empty", () => {
      expect(resolveTankTypeDef("credit_card", []).id).toBe("credit_card");
      expect(resolveTankTypeDef("nope", []).id).toBe("cash");
    });

    it("returns the resolved type name as label", () => {
      expect(tankTypeLabel("savings", types)).toBe("儲蓄");
      expect(tankTypeLabel("liability", types)).toBe("信用卡水箱");
    });
  });

  describe("classification and behavior helpers", () => {
    const types = DEFAULT_TANK_TYPES;

    it("detects asset vs liability classification", () => {
      expect(isAssetClassification({ type: "cash" }, types)).toBe(true);
      expect(isAssetClassification({ type: "asset" }, types)).toBe(true);
      expect(isLiabilityClassification({ type: "credit_card" }, types)).toBe(
        true,
      );
      expect(isLiabilityClassification({ type: "liability" }, types)).toBe(
        true,
      );
      expect(isLiabilityClassification({ type: "cash" }, types)).toBe(false);
    });

    it("reads can_payoff and can_use_for_investment from type def", () => {
      expect(canPayoffTank({ type: "credit_card" }, types)).toBe(true);
      expect(canPayoffTank({ type: "cash" }, types)).toBe(false);
      expect(canUseForInvestment({ type: "cash" }, types)).toBe(true);
      expect(canUseForInvestment({ type: "credit_card" }, types)).toBe(false);
    });

    it("deprecated aliases match classification helpers", () => {
      expect(isCashTank({ type: "cash" })).toBe(true);
      expect(isCashTank({ type: "credit_card" })).toBe(false);
      expect(isCreditCardTank({ type: "credit_card" })).toBe(true);
      expect(isCreditCardTank({ type: "cash" })).toBe(false);
    });
  });

  describe("countTanksUsingType", () => {
    it("counts active tanks matching type, including legacy aliases", () => {
      const tanks = [
        makeTank({ id: "a", type: "cash" }),
        makeTank({ id: "b", type: "asset" }),
        makeTank({ id: "c", type: "credit_card" }),
        makeTank({ id: "d", type: "cash", is_deleted: 1 }),
      ];
      expect(countTanksUsingType("cash", tanks)).toBe(2);
      expect(countTanksUsingType("credit_card", tanks)).toBe(1);
      expect(countTanksUsingType("savings", tanks)).toBe(0);
    });
  });

  describe("groupActiveTanksByType", () => {
    it("groups active tanks under active type defs and orphans via resolve", () => {
      const types = mergeTankTypesWithDefaults([
        makeType({ id: "savings", name: "儲蓄", updated_at: 20 }),
        makeType({
          id: "archived",
          name: "封存類型",
          is_deleted: 1,
          updated_at: 20,
        }),
      ]);
      const tanks = [
        makeTank({ id: "c1", type: "cash", name: "現金" }),
        makeTank({ id: "s1", type: "savings", name: "定存" }),
        makeTank({ id: "legacy", type: "asset", name: "舊資產" }),
        makeTank({ id: "orphan", type: "mystery", name: "未知" }),
        makeTank({ id: "gone", type: "cash", is_deleted: 1 }),
      ];

      const groups = groupActiveTanksByType(tanks, types);
      expect(groups.map((g) => g.typeDef.id)).toEqual(["cash", "savings"]);
      expect(groups[0].tanks.map((t) => t.id).sort()).toEqual([
        "c1",
        "legacy",
        "orphan",
      ]);
      expect(groups[1].tanks.map((t) => t.id)).toEqual(["s1"]);
    });
  });
});

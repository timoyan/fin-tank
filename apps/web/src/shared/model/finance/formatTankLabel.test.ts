import { describe, expect, it } from "vitest";
import {
  DEFAULT_TANK_TYPES,
  formatTankLabel,
} from "@/shared/model/finance/tankTypes";

describe("formatTankLabel", () => {
  it("formats as (type)(currency) name", () => {
    expect(
      formatTankLabel(
        { name: "國泰 Cube 卡", type: "credit_card", currency: "TWD" },
        DEFAULT_TANK_TYPES,
      ),
    ).toBe("(信用卡)(TWD) 國泰 Cube 卡");
    expect(
      formatTankLabel(
        { name: "富邦銀行", type: "cash", currency: "USD" },
        DEFAULT_TANK_TYPES,
      ),
    ).toBe("(現金)(USD) 富邦銀行");
  });

  it("appends card last4 without leading dots", () => {
    expect(
      formatTankLabel(
        {
          name: "Cube",
          type: "credit_card",
          currency: "TWD",
          card_last4: "6126",
        },
        DEFAULT_TANK_TYPES,
      ),
    ).toBe("(信用卡)(TWD) Cube 6126");
  });

  it("includes bank name when kind + bank_id present", () => {
    expect(
      formatTankLabel(
        {
          name: "活存",
          type: "cash",
          kind: "bank_account",
          bank_id: "b1",
          currency: "TWD",
        },
        DEFAULT_TANK_TYPES,
        [{ id: "b1", name: "國泰世華" }],
      ),
    ).toBe("(帳號)(TWD) 國泰世華 · 活存");
  });
});

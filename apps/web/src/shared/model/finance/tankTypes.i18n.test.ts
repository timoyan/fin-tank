import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "@/shared/i18n";
import {
  DEFAULT_TANK_TYPES,
  formatTankLabel,
  getFundingKindDisplayName,
  getTankTypeDisplayName,
  tankTypeLabel,
} from "./tankTypes";
import type { TankTypeDefinition } from "./types";

describe("tankTypes i18n display mapping", () => {
  afterEach(async () => {
    await i18n.changeLanguage("zh-TW");
  });

  it("localizes unmodified built-in default tank types in en and zh-TW without mutating records", async () => {
    const cashDef: TankTypeDefinition = { ...DEFAULT_TANK_TYPES[0] };
    const cardDef: TankTypeDefinition = { ...DEFAULT_TANK_TYPES[1] };

    await i18n.changeLanguage("en");
    expect(getTankTypeDisplayName(cashDef)).toBe("Cash Tank");
    expect(getTankTypeDisplayName(cashDef, { short: true })).toBe("Cash");
    expect(getTankTypeDisplayName(cardDef)).toBe("Credit Card Tank");
    expect(getTankTypeDisplayName(cardDef, { short: true })).toBe(
      "Credit Card",
    );
    expect(tankTypeLabel("cash", [cashDef, cardDef])).toBe("Cash Tank");
    expect(tankTypeLabel("credit_card", [cashDef, cardDef])).toBe(
      "Credit Card Tank",
    );
    // Underlying persisted records MUST remain untouched
    expect(cashDef.name).toBe("現金水箱");
    expect(cardDef.name).toBe("信用卡水箱");

    await i18n.changeLanguage("zh-TW");
    expect(getTankTypeDisplayName(cashDef)).toBe("現金水箱");
    expect(getTankTypeDisplayName(cashDef, { short: true })).toBe("現金");
    expect(getTankTypeDisplayName(cardDef)).toBe("信用卡水箱");
    expect(getTankTypeDisplayName(cardDef, { short: true })).toBe("信用卡");
  });

  it("localizes built-in default tank types when stored name is empty", async () => {
    await i18n.changeLanguage("en");
    expect(getTankTypeDisplayName({ id: "cash", name: "" })).toBe("Cash Tank");
    expect(getTankTypeDisplayName({ id: "credit_card", name: "   " })).toBe(
      "Credit Card Tank",
    );
  });

  it("preserves user-renamed default tank types and custom types verbatim", async () => {
    const renamedCash: TankTypeDefinition = {
      ...DEFAULT_TANK_TYPES[0],
      name: "Daily Wallet",
    };
    const customType: TankTypeDefinition = {
      id: "e_wallet",
      name: "悠遊卡",
      classification: "asset",
      can_payoff: 0,
      can_use_for_investment: 0,
      updated_at: 100,
      is_deleted: 0,
    };

    await i18n.changeLanguage("en");
    expect(getTankTypeDisplayName(renamedCash)).toBe("Daily Wallet");
    expect(getTankTypeDisplayName(renamedCash, { short: true })).toBe(
      "Daily Wallet",
    );
    expect(getTankTypeDisplayName(customType)).toBe("悠遊卡");

    await i18n.changeLanguage("zh-TW");
    expect(getTankTypeDisplayName(renamedCash)).toBe("Daily Wallet");
    expect(getTankTypeDisplayName(customType)).toBe("悠遊卡");
  });

  it("localizes funding kinds and formatTankLabel in en and zh-TW", async () => {
    await i18n.changeLanguage("en");
    expect(getFundingKindDisplayName("bank_account")).toBe("Account");
    expect(getFundingKindDisplayName("credit_card")).toBe("Credit Card");
    expect(getFundingKindDisplayName("cash")).toBe("Cash");
    expect(getFundingKindDisplayName("other")).toBe("Other");
    expect(getFundingKindDisplayName("unknown")).toBeNull();
    expect(getFundingKindDisplayName(null)).toBeNull();

    expect(
      formatTankLabel(
        {
          name: "Cube",
          type: "credit_card",
          currency: "TWD",
          card_last4: "1234",
          kind: "credit_card",
          bank_id: "b1",
        },
        DEFAULT_TANK_TYPES,
        [{ id: "b1", name: "Cathay" }],
      ),
    ).toBe("(Credit Card)(TWD) Cathay · Cube 1234");

    expect(
      formatTankLabel(
        {
          name: "Main Wallet",
          type: "cash",
          currency: "USD",
          card_last4: null,
        },
        DEFAULT_TANK_TYPES,
      ),
    ).toBe("(Cash)(USD) Main Wallet");

    await i18n.changeLanguage("zh-TW");
    expect(
      formatTankLabel(
        {
          name: "Cube",
          type: "credit_card",
          currency: "TWD",
          card_last4: "1234",
          kind: "credit_card",
          bank_id: "b1",
        },
        DEFAULT_TANK_TYPES,
        [{ id: "b1", name: "國泰" }],
      ),
    ).toBe("(信用卡)(TWD) 國泰 · Cube 1234");

    expect(
      formatTankLabel(
        {
          name: "Main Wallet",
          type: "cash",
          currency: "USD",
          card_last4: null,
        },
        DEFAULT_TANK_TYPES,
      ),
    ).toBe("(現金)(USD) Main Wallet");
  });
});

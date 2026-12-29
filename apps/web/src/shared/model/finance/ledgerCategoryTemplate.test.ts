import { describe, expect, it } from "vitest";
import {
  seedLedgerCategoriesFromNames,
  validateLedgerCategoryTemplate,
} from "@/shared/model/finance/ledgerCategoryTemplate";
import type { LedgerCategoryTemplate } from "@/shared/model/finance/types";

const empty: LedgerCategoryTemplate[] = [];

describe("validateLedgerCategoryTemplate", () => {
  it("rejects blank name (VR-01)", () => {
    expect(
      validateLedgerCategoryTemplate({ name: "  ", names: ["餐飲"] }, empty),
    ).toBe("請輸入範本名稱");
  });

  it("rejects duplicate display name among active templates (VR-02)", () => {
    const existing: LedgerCategoryTemplate[] = [
      {
        id: "a",
        name: "旅遊",
        names: ["餐飲"],
        updated_at: 1,
        is_deleted: 0,
      },
    ];
    expect(
      validateLedgerCategoryTemplate(
        { name: "旅遊", names: ["交通"] },
        existing,
      ),
    ).toBe("已有相同名稱的範本");
    expect(
      validateLedgerCategoryTemplate(
        { id: "a", name: "旅遊", names: ["交通"] },
        existing,
      ),
    ).toBeNull();
  });

  it("rejects zero categories (VR-03)", () => {
    expect(
      validateLedgerCategoryTemplate({ name: "空", names: [] }, empty),
    ).toBe("請至少新增一個科目");
  });

  it("rejects blank category names (VR-04)", () => {
    expect(
      validateLedgerCategoryTemplate(
        { name: "有空", names: ["餐飲", "  "] },
        empty,
      ),
    ).toBe("科目名稱不可空白");
  });

  it("rejects duplicate category names within template (VR-05)", () => {
    expect(
      validateLedgerCategoryTemplate(
        { name: "重", names: ["餐飲", " 餐飲 "] },
        empty,
      ),
    ).toBe("同一範本內科目名稱不可重複");
  });

  it("accepts valid unique template", () => {
    expect(
      validateLedgerCategoryTemplate(
        { name: "出差", names: ["交通", "餐飲"] },
        empty,
      ),
    ).toBeNull();
  });
});

describe("seedLedgerCategoriesFromNames", () => {
  it("preserves order and assigns fresh ids", () => {
    const a = seedLedgerCategoriesFromNames("led1", ["撥入", "餐飲"], 100);
    const b = seedLedgerCategoriesFromNames("led1", ["撥入", "餐飲"], 100);
    expect(a.map((c) => c.name)).toEqual(["撥入", "餐飲"]);
    expect(a.every((c) => c.ledger_id === "led1")).toBe(true);
    expect(a.every((c) => c.updated_at === 100)).toBe(true);
    const idsA = new Set(a.map((c) => c.id));
    const idsB = new Set(b.map((c) => c.id));
    expect(idsA.size).toBe(2);
    expect([...idsA].some((id) => idsB.has(id))).toBe(false);
  });
});

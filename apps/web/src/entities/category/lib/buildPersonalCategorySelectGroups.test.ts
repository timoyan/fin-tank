import { describe, expect, it } from "vitest";
import type { CategoryGroup, CategoryItem } from "@/shared/model/finance/types";
import { buildPersonalCategorySelectGroups } from "./buildPersonalCategorySelectGroups";

function group(
  partial: Pick<CategoryGroup, "id" | "name"> &
    Partial<Pick<CategoryGroup, "is_deleted">>,
): CategoryGroup {
  return {
    updated_at: 1,
    is_deleted: 0,
    ...partial,
  };
}

function cat(
  partial: Pick<CategoryItem, "id" | "group_id" | "name" | "type"> &
    Partial<Pick<CategoryItem, "is_deleted">>,
): CategoryItem {
  return {
    updated_at: 1,
    is_deleted: 0,
    ...partial,
  };
}

describe("buildPersonalCategorySelectGroups", () => {
  it("groups active categories in group order with formatCategoryLabel", () => {
    const groups = [
      group({ id: "g1", name: "餐飲" }),
      group({ id: "g2", name: "薪資" }),
    ];
    const categories = [
      cat({ id: "c1", group_id: "g1", name: "午餐", type: "expense" }),
      cat({ id: "c2", group_id: "g2", name: "月薪", type: "income" }),
    ];
    expect(buildPersonalCategorySelectGroups(categories, groups)).toEqual([
      {
        label: "餐飲",
        options: [{ value: "c1", label: "午餐 (支出)" }],
      },
      {
        label: "薪資",
        options: [{ value: "c2", label: "月薪 (收入)" }],
      },
    ]);
  });

  it("skips deleted categories and groups; omits empty groups", () => {
    const groups = [
      group({ id: "g1", name: "餐飲" }),
      group({ id: "g2", name: "已刪群", is_deleted: 1 }),
      group({ id: "g3", name: "空群" }),
    ];
    const categories = [
      cat({ id: "c1", group_id: "g1", name: "午餐", type: "expense" }),
      cat({
        id: "c2",
        group_id: "g1",
        name: "刪掉",
        type: "expense",
        is_deleted: 1,
      }),
      cat({ id: "c3", group_id: "g2", name: "孤兒群", type: "expense" }),
    ];
    const result = buildPersonalCategorySelectGroups(categories, groups);
    expect(result.map((g) => g.label)).toEqual(["餐飲", "未分類"]);
    expect(result[0].options).toEqual([{ value: "c1", label: "午餐 (支出)" }]);
    expect(result[1].options).toEqual([
      { value: "c3", label: "孤兒群 (支出)" },
    ]);
  });

  it("places unknown group_id under 未分類", () => {
    const result = buildPersonalCategorySelectGroups(
      [cat({ id: "c1", group_id: "missing", name: "雜項", type: "expense" })],
      [group({ id: "g1", name: "餐飲" })],
    );
    expect(result).toEqual([
      {
        label: "未分類",
        options: [{ value: "c1", label: "雜項 (支出)" }],
      },
    ]);
  });
});

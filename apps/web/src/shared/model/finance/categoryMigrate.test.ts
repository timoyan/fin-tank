import { describe, expect, it } from "vitest";
import {
  listLegalMigrateTargets,
  planMoveCategoryItem,
} from "@/shared/model/finance/categoryMigrate";
import { SYSTEM_CATEGORY_GROUP_NAME } from "@/shared/model/finance/categoryStats";
import type { CategoryGroup, CategoryItem } from "@/shared/model/finance/types";

const groups: CategoryGroup[] = [
  { id: "g_a", name: "餐飲", updated_at: 1, is_deleted: 0 },
  { id: "g_b", name: "交通", updated_at: 1, is_deleted: 0 },
  {
    id: "g_sys",
    name: SYSTEM_CATEGORY_GROUP_NAME,
    updated_at: 1,
    is_deleted: 0,
  },
];

const categories: CategoryItem[] = [
  {
    id: "c1",
    group_id: "g_a",
    name: "咖啡",
    type: "expense",
    updated_at: 1,
    is_deleted: 0,
  },
  {
    id: "c2",
    group_id: "g_b",
    name: "捷運",
    type: "expense",
    updated_at: 1,
    is_deleted: 0,
  },
  {
    id: "c_dup",
    group_id: "g_b",
    name: "咖啡",
    type: "expense",
    updated_at: 1,
    is_deleted: 0,
  },
  {
    id: "c_init",
    group_id: "g_sys",
    name: "初始化",
    type: "income",
    updated_at: 1,
    is_deleted: 0,
  },
];

describe("planMoveCategoryItem", () => {
  it("moves only group_id and bumps updated_at", () => {
    const withoutDup = categories.filter((c) => c.id !== "c_dup");
    const result = planMoveCategoryItem(withoutDup, groups, "c1", "g_b", 99);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.item.id).toBe("c1");
    expect(result.item.name).toBe("咖啡");
    expect(result.item.type).toBe("expense");
    expect(result.item.group_id).toBe("g_b");
    expect(result.item.updated_at).toBe(99);
  });

  it("rejects same_group", () => {
    const result = planMoveCategoryItem(categories, groups, "c1", "g_a");
    expect(result).toEqual({ ok: false, reason: "same_group" });
  });

  it("rejects duplicate_name after trim", () => {
    const withSpace: CategoryItem[] = categories.map((c) =>
      c.id === "c1" ? { ...c, name: " 咖啡 " } : c,
    );
    const result = planMoveCategoryItem(withSpace, groups, "c1", "g_b");
    expect(result).toEqual({ ok: false, reason: "duplicate_name" });
  });

  it("rejects system_group source and target", () => {
    expect(planMoveCategoryItem(categories, groups, "c_init", "g_a")).toEqual({
      ok: false,
      reason: "system_group",
    });
    expect(planMoveCategoryItem(categories, groups, "c1", "g_sys")).toEqual({
      ok: false,
      reason: "system_group",
    });
  });

  it("rejects no_target when only one non-system group", () => {
    const onlyOne = groups.filter((g) => g.id === "g_a" || g.id === "g_sys");
    const cats = categories.filter((c) => c.group_id === "g_a");
    const result = planMoveCategoryItem(cats, onlyOne, "c1", "g_b");
    expect(result).toEqual({ ok: false, reason: "no_target" });
  });
});

describe("listLegalMigrateTargets", () => {
  it("excludes current and system groups", () => {
    const targets = listLegalMigrateTargets(groups, "g_a");
    expect(targets.map((g) => g.id)).toEqual(["g_b"]);
  });
});

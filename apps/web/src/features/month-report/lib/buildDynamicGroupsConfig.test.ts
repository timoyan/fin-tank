import { describe, expect, it } from "vitest";
import { SYSTEM_CATEGORY_GROUP_NAME } from "@/shared/model/finance/categoryStats";
import type { CategoryGroup, CategoryItem } from "@/shared/model/finance/types";
import { buildDynamicGroupsConfig } from "./buildDynamicGroupsConfig";

const g = (id: string, name: string): CategoryGroup => ({
  id,
  name,
  is_deleted: 0,
  updated_at: 1,
});

const c = (
  id: string,
  name: string,
  groupId: string,
  type: "income" | "expense" = "expense",
): CategoryItem => ({
  id,
  name,
  group_id: groupId,
  type,
  is_deleted: 0,
  updated_at: 1,
});

describe("buildDynamicGroupsConfig", () => {
  it("returns empty when no categories", () => {
    expect(buildDynamicGroupsConfig([], [g("g1", "固定支出")])).toEqual([]);
  });

  it("excludes system category group", () => {
    const groups = [g("sys", SYSTEM_CATEGORY_GROUP_NAME), g("g1", "娛樂")];
    const categories = [c("c1", "Netflix", "g1")];
    const config = buildDynamicGroupsConfig(categories, groups);
    expect(config.map((x) => x.groupName)).toEqual(["娛樂"]);
  });

  it("orders fixed groups before catch-all and liability last", () => {
    const groups = [g("g1", "薪資明細"), g("g2", "信用卡"), g("g3", "其他")];
    const categories = [
      c("c1", "薪", "g1", "income"),
      c("c2", "卡費", "g2"),
      c("c3", "雜項", "g3"),
    ];
    const names = buildDynamicGroupsConfig(categories, groups).map(
      (x) => x.groupName,
    );
    expect(names[0]).toBe("薪資明細");
    expect(names).toContain("其他");
    expect(names[names.length - 1]).toMatch(/信用卡 \(水位呈現\)/);
  });

  it("adds summary row for standard groups", () => {
    const groups = [g("g1", "娛樂")];
    const categories = [c("c1", "Netflix", "g1")];
    const config = buildDynamicGroupsConfig(categories, groups);
    expect(config[0]?.subGroups.some((s) => s.isSummary)).toBe(true);
  });
});

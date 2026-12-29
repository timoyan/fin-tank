import { i18n } from "@/shared/i18n";
import { SYSTEM_CATEGORY_GROUP_NAME } from "@/shared/model/finance/categoryStats";
import type { CategoryGroup, CategoryItem } from "@/shared/model/finance/types";
import type { GroupConfig } from "../report.types";
import { INVESTMENT_REPORT_GROUP_NAME } from "./monthReportSummary";

export function buildDynamicGroupsConfig(
  categories: CategoryItem[] | undefined,
  groups: CategoryGroup[] | undefined,
): GroupConfig[] {
  const groupNameMap = new Map<string, string>();
  for (const g of groups || []) {
    if (g.is_deleted === 1) continue;
    groupNameMap.set(g.id, g.name);
  }

  const uncategorized = i18n.t("groups.uncategorized", {
    ns: "report",
    defaultValue: "未分類",
  });
  const subtotalLabel = i18n.t("groups.subtotal", {
    ns: "report",
    defaultValue: "*合計",
  });
  const balanceSuffix = i18n.t("groups.balanceDisplaySuffix", {
    ns: "report",
    defaultValue: " (水位呈現)",
  });

  const catMap = new Map<string, CategoryItem[]>();
  for (const c of categories || []) {
    if (c.is_deleted === 1) continue;
    const gName = groupNameMap.get(c.group_id) || uncategorized;
    if (gName === SYSTEM_CATEGORY_GROUP_NAME) continue;
    if (!catMap.has(gName)) catMap.set(gName, []);
    catMap.get(gName)?.push(c);
  }

  const sumGroup = (groupName: string, d: Record<string, number>) => {
    const items = catMap.get(groupName) || [];
    return items.reduce((sum, item) => sum + (d[item.id] || 0), 0);
  };

  const buildGroupConfig = (
    groupName: string,
    summaryName?: string,
  ): GroupConfig => {
    const items = catMap.get(groupName) || [];
    const subGroups: GroupConfig["subGroups"] = items.map((item) => ({
      id: item.id,
      name: item.name,
    }));
    if (summaryName) {
      subGroups.push({
        id: `summary-${groupName}`,
        name: summaryName,
        isSummary: true,
        formula: (d: Record<string, number>) => sumGroup(groupName, d),
      });
    }
    return { groupName, subGroups };
  };

  if (catMap.size === 0) return [];

  const config: GroupConfig[] = [];
  const processedGroups = new Set<string>();

  const addGroupIfExist = (groupName: string, summaryName?: string) => {
    if (catMap.has(groupName)) {
      config.push(buildGroupConfig(groupName, summaryName));
      processedGroups.add(groupName);
    }
  };

  addGroupIfExist("薪資明細", subtotalLabel);
  addGroupIfExist("固定支出", subtotalLabel);
  addGroupIfExist("房屋相關", subtotalLabel);
  addGroupIfExist("貸款相關");
  addGroupIfExist("娛樂", subtotalLabel);

  const isLiabilityLikeGroup = (groupName: string) =>
    groupName.includes("負債") || groupName.includes("信用卡");

  for (const groupName of catMap.keys()) {
    if (
      !processedGroups.has(groupName) &&
      groupName !== INVESTMENT_REPORT_GROUP_NAME &&
      !isLiabilityLikeGroup(groupName)
    ) {
      addGroupIfExist(groupName, subtotalLabel);
    }
  }

  addGroupIfExist(INVESTMENT_REPORT_GROUP_NAME, subtotalLabel);

  for (const groupName of catMap.keys()) {
    if (processedGroups.has(groupName)) continue;
    if (!isLiabilityLikeGroup(groupName)) continue;
    config.push({
      groupName: `${groupName}${balanceSuffix}`,
      subGroups: [
        ...(catMap.get(groupName) || []).map((item) => ({
          id: item.id,
          name: item.name,
        })),
        {
          id: `summary-${groupName}`,
          name: subtotalLabel,
          isSummary: true,
          formula: (d) => sumGroup(groupName, d),
        },
      ],
    });
    processedGroups.add(groupName);
  }

  return config;
}

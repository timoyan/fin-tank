import { describe, expect, it } from "vitest";
import {
  expandableGroupNames,
  groupMonthTotal,
  reportMonthGrandTotal,
} from "@/features/month-report/lib/groupMonthTotal";
import type { GroupConfig } from "@/features/month-report/report.types";

const entertainment: GroupConfig = {
  groupName: "娛樂",
  subGroups: [
    { id: "netflix", name: "Netflix" },
    { id: "youtube", name: "Youtube" },
    {
      id: "summary-娛樂",
      name: "*合計",
      isSummary: true,
      formula: (d) => (d.netflix || 0) + (d.youtube || 0),
    },
  ],
};

const loanNoSummary: GroupConfig = {
  groupName: "貸款相關",
  subGroups: [
    { id: "mortgage", name: "房貸" },
    { id: "car", name: "車貸" },
  ],
};

const salary: GroupConfig = {
  groupName: "薪資明細",
  subGroups: [
    { id: "pay", name: "薪資" },
    {
      id: "summary-薪資",
      name: "*合計",
      isSummary: true,
      formula: (d) => d.pay || 0,
    },
  ],
};

describe("groupMonthTotal", () => {
  it("uses summary formula when present (signed, not abs of children)", () => {
    const monthData = { netflix: -420, youtube: -1671 };
    const total = groupMonthTotal(entertainment, monthData);
    expect(total).toBe(-2091);
    const absSum = Math.abs(monthData.netflix) + Math.abs(monthData.youtube);
    expect(total).not.toBe(absSum);
    expect(total).toBe(entertainment.subGroups[2]?.formula?.(monthData));
  });

  it("falls back to signed sum of non-summary rows without formula", () => {
    const monthData = { mortgage: -10000, car: -3000 };
    expect(groupMonthTotal(loanNoSummary, monthData)).toBe(-13000);
    const absSum = Math.abs(-10000) + Math.abs(-3000);
    expect(groupMonthTotal(loanNoSummary, monthData)).not.toBe(absSum);
  });

  it("returns 0 for empty month data", () => {
    expect(groupMonthTotal(entertainment, {})).toBe(0);
    expect(groupMonthTotal(loanNoSummary, {})).toBe(0);
  });
});

describe("reportMonthGrandTotal", () => {
  it("sums signed group totals across all groups for the month", () => {
    const monthData = {
      netflix: -420,
      youtube: -1671,
      pay: 50000,
      mortgage: -10000,
      car: -3000,
    };
    const groups = [entertainment, salary, loanNoSummary];
    expect(reportMonthGrandTotal(groups, monthData)).toBe(
      -2091 + 50000 + -13000,
    );
  });
});

describe("expandableGroupNames", () => {
  it("skips hideHeader groups", () => {
    const groups: GroupConfig[] = [
      entertainment,
      {
        groupName: "隱藏",
        hideHeader: true,
        subGroups: [{ id: "x", name: "x" }],
      },
    ];
    expect(expandableGroupNames(groups)).toEqual(["娛樂"]);
  });
});

import { describe, expect, it } from "vitest";
import { sanitizeChatReadWidgets } from "./types";

describe("sanitizeChatReadWidgets finiteNum strictness", () => {
  const base = {
    kind: "month_cashflow_summary" as const,
    month: "2026-01",
    expense_twd: 1,
    net_twd: 0,
    top_categories: [],
  };

  it.each([
    ["null", null],
    ["empty string", ""],
    ["false", false],
    ["array", []],
  ])("rejects income_twd when value is %s", (_label, income_twd) => {
    expect(sanitizeChatReadWidgets([{ ...base, income_twd }])).toBeUndefined();
  });

  it("accepts real finite numbers", () => {
    expect(sanitizeChatReadWidgets([{ ...base, income_twd: 100 }])).toEqual([
      { ...base, income_twd: 100 },
    ]);
  });
});

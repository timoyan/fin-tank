import { describe, expect, it } from "vitest";
import { personalViewFromTab } from "@/shared/lib/uiQuery";

describe("personalViewFromTab", () => {
  it("maps missing and tx to 流水", () => {
    expect(personalViewFromTab(null)).toBe("tx");
    expect(personalViewFromTab(undefined)).toBe("tx");
    expect(personalViewFromTab("tx")).toBe("tx");
    expect(personalViewFromTab("other")).toBe("tx");
  });

  it("maps tanks/loans/invest/portfolio to 帳戶", () => {
    expect(personalViewFromTab("tanks")).toBe("accounts");
    expect(personalViewFromTab("loans")).toBe("accounts");
    expect(personalViewFromTab("invest")).toBe("accounts");
    expect(personalViewFromTab("portfolio")).toBe("accounts");
  });
});

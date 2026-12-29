import { describe, expect, it } from "vitest";
import {
  currentMonthFilterRange,
  defaultFundingIdForCurrency,
  LEGACY_DEMO_FUNDING_ID,
} from "./transactionListHelpers";

describe("defaultFundingIdForCurrency", () => {
  it("returns empty when no funding locations exist (never hardcodes demo id)", () => {
    expect(defaultFundingIdForCurrency([], "TWD")).toBe("");
    expect(defaultFundingIdForCurrency([], "TWD")).not.toBe(
      LEGACY_DEMO_FUNDING_ID,
    );
  });

  it("returns the first same-currency funding id", () => {
    expect(
      defaultFundingIdForCurrency(
        [
          { id: "usd", currency: "USD", is_deleted: 0 },
          { id: "twd-1", currency: "TWD", is_deleted: 0 },
          { id: "twd-2", currency: "TWD", is_deleted: 0 },
        ],
        "TWD",
      ),
    ).toBe("twd-1");
  });

  it("skips deleted locations", () => {
    expect(
      defaultFundingIdForCurrency(
        [
          { id: "gone", currency: "TWD", is_deleted: 1 },
          { id: "live", currency: "TWD", is_deleted: 0 },
        ],
        "TWD",
      ),
    ).toBe("live");
  });
});

describe("currentMonthFilterRange", () => {
  it("returns first and last day of the given local month", () => {
    expect(currentMonthFilterRange("2026-09-23")).toEqual({
      from: "2026-09-01",
      to: "2026-09-30",
    });
    expect(currentMonthFilterRange("2026-02-10")).toEqual({
      from: "2026-02-01",
      to: "2026-02-28",
    });
  });
});

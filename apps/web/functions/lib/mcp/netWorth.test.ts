import { describe, expect, it } from "vitest";
import { sumAssetTanksTwd } from "./netWorth";

describe("sumAssetTanksTwd", () => {
  it("sums asset balance_twd and skips liability", () => {
    expect(
      sumAssetTanksTwd([
        {
          classification: "asset",
          balance_twd: 1000,
          balance_native: 1000,
        },
        {
          classification: "liability",
          balance_twd: -500,
          balance_native: -500,
        },
        {
          classification: "asset",
          balance_twd: null,
          balance_native: 200,
        },
      ]),
    ).toBe(1200);
  });
});

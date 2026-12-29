import { describe, expect, it } from "vitest";
import { sumPartyMonthPnl } from "@/features/manage-portfolio-books/lib/sumPartyMonthPnl";

describe("sumPartyMonthPnl", () => {
  it("sums multi-party positive and negative pnl", () => {
    const parties = new Map([
      ["a", { pnl: 100 }],
      ["b", { pnl: -30 }],
    ]);
    expect(sumPartyMonthPnl(parties, ["a", "b"])).toBe(70);
  });

  it("treats missing map entries as 0", () => {
    const parties = new Map([["a", { pnl: 50 }]]);
    expect(sumPartyMonthPnl(parties, ["a", "b"])).toBe(50);
  });

  it("equals the sole party's pnl for a single member", () => {
    const parties = new Map([["a", { pnl: -12 }]]);
    expect(sumPartyMonthPnl(parties, ["a"])).toBe(-12);
  });

  it("returns 0 when all pnl are zero", () => {
    const parties = new Map([
      ["a", { pnl: 0 }],
      ["b", { pnl: 0 }],
    ]);
    expect(sumPartyMonthPnl(parties, ["a", "b"])).toBe(0);
  });
});

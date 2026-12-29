import { describe, expect, it } from "vitest";
import { displayMoney } from "@/shared/lib/displayMoney";

describe("displayMoney", () => {
  it("formats when visible", () => {
    expect(displayMoney(true, 1234, "TWD")).toBe("NT$ 1,234");
  });

  it("masks with currency symbol when hidden", () => {
    expect(displayMoney(false, 1234, "TWD")).toBe("NT$ •••••");
    expect(displayMoney(false, -99, "USD")).toBe("US$ •••••");
  });

  it("forwards format opts when visible", () => {
    expect(displayMoney(true, 100, "TWD", { signed: true })).toBe("NT$ +100");
    expect(displayMoney(true, 628.49, "TWD", { decimals: true })).toBe(
      "NT$ 628.49",
    );
  });

  it("ignores opts when hidden", () => {
    expect(displayMoney(false, 100, "TWD", { signed: true })).toBe("NT$ •••••");
  });
});

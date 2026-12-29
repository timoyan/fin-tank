import { describe, expect, it } from "vitest";
import { setLocale } from "@/shared/i18n";
import { receiptImageAlt } from "./receiptHelpers";

describe("receiptImageAlt", () => {
  it("names a single receipt with the expense detail", () => {
    expect(receiptImageAlt(0, 1, "2026-03-01 餐費 午餐")).toBe(
      "收據，2026-03-01 餐費 午餐",
    );
  });

  it("numbers receipts when there is more than one", () => {
    expect(receiptImageAlt(1, 2, "2026-03-01 餐費")).toBe(
      "第 2 張收據，2026-03-01 餐費",
    );
  });

  it("drops blank detail", () => {
    expect(receiptImageAlt(0, 1, "   ")).toBe("收據");
  });

  it("localizes receipt alt text in en", async () => {
    await setLocale("en");
    expect(receiptImageAlt(0, 1, "2026-03-01 餐費 午餐")).toBe(
      "Receipt, 2026-03-01 餐費 午餐",
    );
    expect(receiptImageAlt(1, 2, "2026-03-01 餐費")).toBe(
      "Receipt 2, 2026-03-01 餐費",
    );
    expect(receiptImageAlt(0, 1, "   ")).toBe("Receipt");
  });
});

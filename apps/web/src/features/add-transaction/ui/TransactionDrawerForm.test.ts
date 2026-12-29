import { describe, expect, it } from "vitest";
import { resolveSourceTankPlaceholder } from "./TransactionDrawerForm";

describe("resolveSourceTankPlaceholder", () => {
  it("uses transfer / income / selected liability — not category bank names", () => {
    expect(
      resolveSourceTankPlaceholder({
        isTransferMode: true,
        categoryType: "expense",
        selectedIsLiability: false,
      }),
    ).toBe("請選擇轉出帳戶");
    expect(
      resolveSourceTankPlaceholder({
        isTransferMode: false,
        categoryType: "income",
        selectedIsLiability: false,
      }),
    ).toBe("請選擇入帳資產帳戶");
    expect(
      resolveSourceTankPlaceholder({
        isTransferMode: false,
        categoryType: "expense",
        selectedIsLiability: true,
      }),
    ).toBe("請選擇負債帳戶");
    expect(
      resolveSourceTankPlaceholder({
        isTransferMode: false,
        categoryType: "expense",
        selectedIsLiability: false,
      }),
    ).toBe("請選擇扣款資產帳戶");
  });
});

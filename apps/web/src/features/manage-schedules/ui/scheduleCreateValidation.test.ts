import { describe, expect, it } from "vitest";
import {
  type ScheduleCreateValidationInput,
  validateScheduleCreateStep,
} from "./scheduleCreateValidation";

function base(
  over: Partial<ScheduleCreateValidationInput> = {},
): ScheduleCreateValidationInput {
  return {
    name: "房租",
    amount: "10000",
    sourceTankId: "cash",
    destTankId: "",
    kind: "cash",
    categoryId: "cat-rent",
    instrumentId: "",
    investSourceOk: true,
    frequency: "monthly",
    interval: "1",
    intervalYears: "0",
    intervalMonths: "0",
    intervalWeeks: "0",
    intervalDays: "0",
    dayOfMonth: "5",
    weekday: "1",
    monthOfYear: "1",
    startDate: "2026-08-01",
    ...over,
  };
}

describe("validateScheduleCreateStep", () => {
  it("step 1 requires a name", () => {
    expect(validateScheduleCreateStep(1, base({ name: "  " }))).toBe(
      "請填寫名稱",
    );
    expect(validateScheduleCreateStep(1, base())).toBeNull();
  });

  it("step 2 requires amount, account, and cash category", () => {
    expect(validateScheduleCreateStep(2, base({ amount: "0" }))).toBe(
      "請填寫有效金額",
    );
    expect(validateScheduleCreateStep(2, base({ sourceTankId: "" }))).toBe(
      "請選擇帳戶",
    );
    expect(validateScheduleCreateStep(2, base({ categoryId: "" }))).toBe(
      "收支排程需選擇科目",
    );
  });

  it("step 2 transfer needs a different dest account", () => {
    expect(
      validateScheduleCreateStep(
        2,
        base({ kind: "transfer", destTankId: "cash" }),
      ),
    ).toBe("請選擇不同的轉入帳戶");
  });

  it("step 4 requires a start date", () => {
    expect(validateScheduleCreateStep(4, base({ startDate: "" }))).toBe(
      "請設定開始日",
    );
    expect(validateScheduleCreateStep(4, base())).toBeNull();
  });
});

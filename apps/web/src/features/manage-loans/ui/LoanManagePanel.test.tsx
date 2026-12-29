import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Loan, LoanRatePeriod } from "@/shared/model/finance/types";
import { LoanManagePanel } from "./LoanManagePanel";

describe("LoanManagePanel", () => {
  const mockLoan: Loan = {
    id: "loan1",
    name: "Test Loan",
    kind: "mortgage",
    currency: "TWD",
    original_principal: 10000,
    balance: 5000,
    payment_amount: 1000,
    term_months: 12,
    payment_day: 1,
    debit_funding_id: "cash1",
    interest_category_id: "int1",
    principal_category_id: "prin1",
    fee_category_id: null,
    start_date: "2024-01-01",
    end_date: "2025-01-01",
    grace_end_date: null,
    debit_from_date: "2024-01-01",
    status: "open",
    note: null,
    updated_at: 1,
    is_deleted: 0,
  };

  const mockRatePeriods: LoanRatePeriod[] = [
    {
      id: "rp1",
      loan_id: "loan1",
      effective_from: "2024-01-01",
      annual_rate_pct: 2.5,
      updated_at: 1,
      is_deleted: 0,
    },
  ];

  it("should trigger onAdjustRate with correct state", async () => {
    const onAdjustRate = vi.fn();
    render(
      <LoanManagePanel
        selected={mockLoan}
        loanRatePeriods={mockRatePeriods}
        onAdjustRate={onAdjustRate}
        onPrepay={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    const user = userEvent.setup();

    // Type in rate input
    const inputs = screen.getAllByRole("spinbutton");
    const rateInput = inputs[0]; // Assuming it's the first number input in the manage section
    await user.type(rateInput, "3.5");

    await user.click(screen.getByRole("button", { name: "新增利率段" }));

    // Should pass the default today's date and the newly typed rate
    expect(onAdjustRate).toHaveBeenCalledWith(expect.any(String), 3.5);
  });

  it("should trigger onPrepay with correct state", async () => {
    const onPrepay = vi.fn();
    render(
      <LoanManagePanel
        selected={mockLoan}
        loanRatePeriods={mockRatePeriods}
        onAdjustRate={vi.fn()}
        onPrepay={onPrepay}
        onDelete={vi.fn()}
      />,
    );

    const user = userEvent.setup();

    // Type in prepay amount and fee
    const amtInput = screen.getByPlaceholderText("還本金額");
    const feeInput = screen.getByPlaceholderText("手續費");

    await user.type(amtInput, "2000");
    await user.type(feeInput, "15");

    await user.click(screen.getByRole("button", { name: "確認清償" }));

    expect(onPrepay).toHaveBeenCalledWith(expect.any(String), 2000, 15);
  });
});

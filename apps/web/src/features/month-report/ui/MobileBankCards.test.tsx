import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Bank, BankBillPayment } from "@/shared/model/finance/types";
import MobileBankCards from "./MobileBankCards";

afterEach(() => {
  cleanup();
});

const mockMonths = ["2026.07", "2026.08", "2026.09"];

const mockBanks: Bank[] = [
  {
    id: "bank_ctbc",
    name: "中信銀行",
    typical_statement_day: 15,
    is_deleted: 0,
    updated_at: 1770000000000,
  },
  {
    id: "bank_esun",
    name: "玉山銀行",
    typical_statement_day: 20,
    is_deleted: 0,
    updated_at: 1770000000000,
  },
];

const mockPayments: BankBillPayment[] = [
  {
    id: "p1",
    user_id: "u1",
    bank_id: "bank_ctbc",
    bill_year_month: "2026-07",
    paid_at: 1770000000000,
    amount: 15000,
    currency: "TWD",
    debit_funding_id: "fund_1",
    is_deleted: 0,
    updated_at: 1770000000000,
  },
  {
    id: "p2",
    user_id: "u1",
    bank_id: "bank_ctbc",
    bill_year_month: "2026-08",
    paid_at: 1770000000000,
    amount: 25000,
    currency: "TWD",
    debit_funding_id: "fund_1",
    is_deleted: 0,
    updated_at: 1770000000000,
  },
];

describe("MobileBankCards", () => {
  it("renders bank payment summary and active items correctly", () => {
    render(
      <MobileBankCards
        months={mockMonths}
        banks={mockBanks}
        bankBillPayments={mockPayments}
        initialMonth="2026.07"
      />,
    );

    // 檢查總覽卡片
    expect(screen.getByTestId("bank-summary-total").textContent).toContain(
      "15,000",
    );

    // 檢查銀行明細（玉山銀行 0 元預設隱藏）
    expect(screen.getByText("中信銀行")).toBeTruthy();
    expect(screen.queryByText("玉山銀行")).toBeNull();
  });

  it("switches month when clicking month tabs and triggers scrollIntoView", async () => {
    const scrollIntoViewMock = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

    const user = userEvent.setup();
    render(
      <MobileBankCards
        months={mockMonths}
        banks={mockBanks}
        bankBillPayments={mockPayments}
        initialMonth="2026.07"
      />,
    );

    // 切換到 8 月
    const augustTab = screen.getByRole("button", { name: "8月" });
    await user.click(augustTab);

    expect(screen.getByTestId("bank-summary-total").textContent).toContain(
      "25,000",
    );
    expect(screen.getByText("中信銀行")).toBeTruthy();
    expect(scrollIntoViewMock).toHaveBeenCalled();
  });

  it("shows empty state when active month has no bank payments", () => {
    render(
      <MobileBankCards
        months={mockMonths}
        banks={mockBanks}
        bankBillPayments={mockPayments}
        initialMonth="2026.09"
      />,
    );

    expect(screen.getByText("本月尚無任何銀行帳單繳費紀錄")).toBeTruthy();
  });

  it("toggles zero-amount bank items", async () => {
    const user = userEvent.setup();
    render(
      <MobileBankCards
        months={mockMonths}
        banks={mockBanks}
        bankBillPayments={mockPayments}
        initialMonth="2026.07"
      />,
    );

    // 7 月玉山銀行預設隱藏
    expect(screen.queryByText("玉山銀行")).toBeNull();

    // 點擊「隱藏 0 項目」切換為「顯示 0 項目」
    const toggleBtn = screen.getByTestId("toggle-show-zero");
    await user.click(toggleBtn);

    // 玉山銀行應顯示
    expect(screen.getByText("玉山銀行")).toBeTruthy();
  });
});

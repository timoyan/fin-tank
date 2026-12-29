import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GroupConfig } from "../report.types";
import MobileLedgerCards from "./MobileLedgerCards";

afterEach(() => {
  cleanup();
});

const mockGroupsConfig: GroupConfig[] = [
  {
    groupName: "日常支出",
    subGroups: [
      { id: "c_food", name: "餐飲" },
      { id: "c_transport", name: "交通" },
    ],
  },
  {
    groupName: "固定薪資",
    subGroups: [{ id: "c_salary", name: "本業薪資" }],
  },
];

const mockCategories = [
  {
    id: "c_food",
    name: "餐飲",
    type: "expense" as const,
    group_id: "g1",
    updated_at: 0,
    is_deleted: 0,
  },
  {
    id: "c_transport",
    name: "交通",
    type: "expense" as const,
    group_id: "g1",
    updated_at: 0,
    is_deleted: 0,
  },
  {
    id: "c_salary",
    name: "本業薪資",
    type: "income" as const,
    group_id: "g2",
    updated_at: 0,
    is_deleted: 0,
  },
];

const mockMonths = ["2026.07", "2026.08", "2026.09"];

const mockProjections = {
  "2026.08": {
    c_food: -8000,
    c_transport: -2000,
    c_salary: 50000,
  },
  "2026.07": {
    c_food: -6000,
    c_transport: -1000,
    c_salary: 40000,
  },
  "2026.09": {},
};

describe("MobileLedgerCards", () => {
  it("renders month summary correctly for initial month", () => {
    render(
      <MobileLedgerCards
        groupsConfig={mockGroupsConfig}
        months={mockMonths}
        projections={mockProjections}
        categories={mockCategories}
        initialMonth="2026.08"
      />,
    );

    // 總收入 50,000，總支出 10,000，結餘 +40,000
    expect(screen.getByTestId("summary-total-income").textContent).toContain(
      "50,000",
    );
    expect(screen.getByTestId("summary-total-expense").textContent).toContain(
      "10,000",
    );
    expect(screen.getByTestId("summary-net-balance").textContent).toContain(
      "40,000",
    );
    expect(
      screen.getByTestId("summary-broad-savings-rate").textContent,
    ).toContain("80.0%");
    expect(
      screen.getByTestId("summary-liquidity-savings-rate").textContent,
    ).toContain("80.0%");
    expect(screen.queryByTestId("summary-investment-pnl")).toBeNull();
  });

  it("toggles savings breakdown details and shows '-' when income is zero", async () => {
    const user = userEvent.setup();
    render(
      <MobileLedgerCards
        groupsConfig={mockGroupsConfig}
        months={mockMonths}
        projections={mockProjections}
        categories={mockCategories}
        dualSavingsContext={{
          mortgagePrincipalCategoryIds: new Set(),
          voluntaryPensionCategoryIds: new Set(),
          fallbackMonthlyVoluntaryPensionTwd: 3_000,
          investNetTwdByMonth: { "2026.08": 10_000 },
        }}
        initialMonth="2026.08"
      />,
    );

    const toggle = screen.getByTestId("summary-savings-breakdown-toggle");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByTestId("summary-savings-breakdown")).toBeNull();

    await user.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const breakdown = screen.getByTestId("summary-savings-breakdown");
    expect(breakdown.textContent).toContain("現金留存");
    expect(breakdown.textContent).toContain("(退休設定估算)");

    cleanup();
    render(
      <MobileLedgerCards
        groupsConfig={mockGroupsConfig}
        months={mockMonths}
        projections={mockProjections}
        categories={mockCategories}
        initialMonth="2026.09"
      />,
    );
    expect(
      screen.getByTestId("summary-broad-savings-rate").textContent,
    ).toContain("-");
    expect(
      screen.getByTestId("summary-liquidity-savings-rate").textContent,
    ).toContain("-");
  });

  it("displays separate 投資損益 row in summary card when 投資 is non-zero without affecting totalExpense", () => {
    render(
      <MobileLedgerCards
        groupsConfig={[
          ...mockGroupsConfig,
          {
            groupName: "投資",
            subGroups: [{ id: "c_inv_loss", name: "已實現虧損" }],
          },
        ]}
        months={mockMonths}
        projections={{
          ...mockProjections,
          "2026.08": {
            ...mockProjections["2026.08"],
            c_inv_loss: -18000,
          },
        }}
        categories={mockCategories}
        initialMonth="2026.08"
      />,
    );

    expect(screen.getByTestId("summary-total-expense").textContent).toContain(
      "10,000",
    );
    expect(screen.getByTestId("summary-investment-pnl").textContent).toContain(
      "18,000",
    );
  });

  it("allows switching months via month tabs", async () => {
    // 模擬 scrollIntoView
    const scrollIntoViewMock = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

    const user = userEvent.setup();
    render(
      <MobileLedgerCards
        groupsConfig={mockGroupsConfig}
        months={mockMonths}
        projections={mockProjections}
        categories={mockCategories}
        initialMonth="2026.08"
      />,
    );

    // 點擊 7 月 tab
    const julyTab = screen.getByRole("button", { name: "7月" });
    await user.click(julyTab);

    expect(screen.getByTestId("summary-total-income").textContent).toContain(
      "40,000",
    );
    expect(screen.getByTestId("summary-total-expense").textContent).toContain(
      "7,000",
    );
    expect(scrollIntoViewMock).toHaveBeenCalled();
  });

  it("expands and collapses group card sub-items on click", async () => {
    const user = userEvent.setup();
    render(
      <MobileLedgerCards
        groupsConfig={mockGroupsConfig}
        months={mockMonths}
        projections={mockProjections}
        categories={mockCategories}
        initialMonth="2026.08"
      />,
    );

    const expenseCard = screen.getByTestId("group-card-日常支出");
    expect(screen.queryByText("餐飲")).toBeNull();

    // 點擊展開
    const toggleHeaderBtn = expenseCard.querySelector("button");
    if (toggleHeaderBtn) {
      await user.click(toggleHeaderBtn);
    }
    expect(screen.getByText("餐飲")).toBeTruthy();
    expect(screen.getByText("交通")).toBeTruthy();

    // 再次點擊收合
    if (toggleHeaderBtn) {
      await user.click(toggleHeaderBtn);
    }
    expect(screen.queryByText("餐飲")).toBeNull();
  });

  it("shows empty state when no transactions exist in the active month", () => {
    render(
      <MobileLedgerCards
        groupsConfig={mockGroupsConfig}
        months={mockMonths}
        projections={mockProjections}
        categories={mockCategories}
        initialMonth="2026.09"
      />,
    );

    expect(screen.getByText("本月尚無任何收支記錄")).toBeTruthy();
  });

  it("toggles zero-amount categories and sub-items", async () => {
    const user = userEvent.setup();
    render(
      <MobileLedgerCards
        groupsConfig={mockGroupsConfig}
        months={mockMonths}
        projections={mockProjections}
        categories={mockCategories}
        initialMonth="2026.09"
      />,
    );

    // 預設 9 月為空，顯示空狀態且無分類卡片
    expect(screen.getByText("本月尚無任何收支記錄")).toBeTruthy();
    expect(screen.queryByTestId("group-card-日常支出")).toBeNull();

    // 點擊「隱藏 0 項目」切換為「顯示 0 項目」
    const toggleBtn = screen.getByTestId("toggle-show-zero");
    await user.click(toggleBtn);

    // 切換後應顯示 0 元群組卡片
    const zeroExpenseCard = screen.getByTestId("group-card-日常支出");
    expect(zeroExpenseCard).toBeTruthy();

    // 點擊展開卡片，應列出金額為 0 的子科目
    const zeroCardBtn = zeroExpenseCard.querySelector("button");
    if (zeroCardBtn) {
      await user.click(zeroCardBtn);
    }
    expect(screen.getByText("餐飲")).toBeTruthy();
    expect(screen.getByText("交通")).toBeTruthy();
  });
});

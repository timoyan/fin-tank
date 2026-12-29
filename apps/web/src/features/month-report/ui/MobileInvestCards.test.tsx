import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PersonalInvestMonthRow } from "../lib/personalInvestMonthStats";
import MobileInvestCards from "./MobileInvestCards";

afterEach(() => {
  cleanup();
});

const mockMonths = ["2026.07", "2026.08", "2026.09"];

const mockRows: PersonalInvestMonthRow[] = [
  {
    instrumentId: "inst_0050",
    label: "元大台灣50 (0050)",
    monthSpend: {
      "2026.07": 30000,
      "2026.08": 50000,
      "2026.09": 0,
    },
    monthSell: {
      "2026.07": 10000,
      "2026.08": 0,
      "2026.09": 0,
    },
    monthNet: {
      "2026.07": 20000,
      "2026.08": 50000,
      "2026.09": 0,
    },
  },
  {
    instrumentId: "inst_voo",
    label: "Vanguard S&P 500 (VOO)",
    monthSpend: {
      "2026.07": 0,
      "2026.08": 0,
      "2026.09": 0,
    },
    monthSell: {
      "2026.07": 15000,
      "2026.08": 0,
      "2026.09": 0,
    },
    monthNet: {
      "2026.07": -15000,
      "2026.08": 0,
      "2026.09": 0,
    },
  },
];

const mockTotalsByCurrency = {
  TWD: {
    "2026.07": 30000,
    "2026.08": 50000,
    "2026.09": 0,
  },
  USD: {
    "2026.07": 0,
    "2026.08": 0,
    "2026.09": 0,
  },
};

const mockSellTotalsByCurrency = {
  TWD: {
    "2026.07": 10000,
    "2026.08": 0,
    "2026.09": 0,
  },
  USD: {
    "2026.07": 500,
    "2026.08": 0,
    "2026.09": 0,
  },
};

const mockNetTotalsByCurrency = {
  TWD: {
    "2026.07": 20000,
    "2026.08": 50000,
    "2026.09": 0,
  },
  USD: {
    "2026.07": -500,
    "2026.08": 0,
    "2026.09": 0,
  },
};

describe("MobileInvestCards", () => {
  it("renders investment summary (buy, sell, net) and active items including sell-only", () => {
    render(
      <MobileInvestCards
        months={mockMonths}
        rows={mockRows}
        totalsByCurrency={mockTotalsByCurrency}
        sellTotalsByCurrency={mockSellTotalsByCurrency}
        netTotalsByCurrency={mockNetTotalsByCurrency}
        initialMonth="2026.07"
      />,
    );

    // 檢查總覽卡片（買入、賣出、淨投入）
    expect(
      screen.getByTestId("invest-summary-total-TWD").textContent,
    ).toContain("30,000");
    expect(screen.getByTestId("invest-summary-sell-TWD").textContent).toContain(
      "10,000",
    );
    expect(screen.getByTestId("invest-summary-net-TWD").textContent).toContain(
      "20,000",
    );
    expect(screen.getByTestId("invest-summary-sell-USD").textContent).toContain(
      "500",
    );

    // 檢查標的明細（預設隱藏買賣皆為 0 的項目，但僅有賣出之 VOO 會顯示）
    expect(screen.getByText("元大台灣50 (0050)")).toBeTruthy();
    expect(screen.getByText("Vanguard S&P 500 (VOO)")).toBeTruthy();
  });

  it("switches month when clicking month tabs and triggers scrollIntoView", async () => {
    const scrollIntoViewMock = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

    const user = userEvent.setup();
    render(
      <MobileInvestCards
        months={mockMonths}
        rows={mockRows}
        totalsByCurrency={mockTotalsByCurrency}
        sellTotalsByCurrency={mockSellTotalsByCurrency}
        netTotalsByCurrency={mockNetTotalsByCurrency}
        initialMonth="2026.07"
      />,
    );

    // 切換到 8 月
    const augustTab = screen.getByRole("button", { name: "8月" });
    await user.click(augustTab);

    expect(
      screen.getByTestId("invest-summary-total-TWD").textContent,
    ).toContain("50,000");
    expect(screen.getByText("元大台灣50 (0050)")).toBeTruthy();
    // VOO 在 8 月買賣皆為 0，預設隱藏
    expect(screen.queryByText("Vanguard S&P 500 (VOO)")).toBeNull();
    expect(scrollIntoViewMock).toHaveBeenCalled();
  });

  it("shows empty state when active month has no investment activity", () => {
    render(
      <MobileInvestCards
        months={mockMonths}
        rows={mockRows}
        totalsByCurrency={mockTotalsByCurrency}
        sellTotalsByCurrency={mockSellTotalsByCurrency}
        netTotalsByCurrency={mockNetTotalsByCurrency}
        initialMonth="2026.09"
      />,
    );

    expect(screen.getByText("本月尚無任何個人投資買賣")).toBeTruthy();
  });

  it("toggles zero-amount investment items", async () => {
    const user = userEvent.setup();
    render(
      <MobileInvestCards
        months={mockMonths}
        rows={mockRows}
        totalsByCurrency={mockTotalsByCurrency}
        sellTotalsByCurrency={mockSellTotalsByCurrency}
        netTotalsByCurrency={mockNetTotalsByCurrency}
        initialMonth="2026.09"
      />,
    );

    // 9 月預設為空
    expect(screen.getByText("本月尚無任何個人投資買賣")).toBeTruthy();

    // 點擊「隱藏 0 項目」切換為「顯示 0 項目」
    const toggleBtn = screen.getByTestId("toggle-show-zero");
    await user.click(toggleBtn);

    // 0 元標的卡片應顯示
    expect(screen.getByText("元大台灣50 (0050)")).toBeTruthy();
    expect(screen.getByText("Vanguard S&P 500 (VOO)")).toBeTruthy();
  });
});

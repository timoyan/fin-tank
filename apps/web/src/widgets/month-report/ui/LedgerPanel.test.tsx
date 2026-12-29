import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { withQueryClient } from "@/test/withQueryClient";
import LedgerPanel from "./LedgerPanel";

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: () => ({
      json: () =>
        Promise.resolve({
          year: new Date().getFullYear(),
          months: Array.from({ length: 12 }, (_, i) => {
            const y = new Date().getFullYear();
            return {
              month: `${y}-${String(i + 1).padStart(2, "0")}`,
              income_twd: 0,
              expense_twd: 0,
              net_twd: 0,
              by_category: [],
            };
          }),
        }),
    }),
  },
}));

vi.mock("@/shared/model/appContext", () => ({
  useOptionalAppUser: () => null,
  useCatalogSessionEnabled: () => false,
  useApp: () => ({
    syncStatus: "synced" as const,
    isOnline: true,
    wsLive: false,
    user: null,
    logout: () => {},
    triggerSync: () => {},
    isMobile: false,
  }),
}));

afterEach(() => {
  cleanup();
});

describe("LedgerPanel responsive rendering", () => {
  it("renders both desktop table and mobile cards containers for ledger tab", async () => {
    render(
      withQueryClient(
        <MemoryRouter>
          <NuqsTestingAdapter>
            <LedgerPanel variant="page" />
          </NuqsTestingAdapter>
        </MemoryRouter>,
      ),
    );

    await waitFor(() => {
      expect(screen.getByTestId("mobile-ledger-cards")).toBeTruthy();
      expect(screen.getByTestId("month-report-month-totals")).toBeTruthy();
    });
  });

  it("renders both desktop table and mobile cards containers for investment tab", async () => {
    const user = userEvent.setup();
    render(
      withQueryClient(
        <MemoryRouter>
          <NuqsTestingAdapter>
            <LedgerPanel variant="page" />
          </NuqsTestingAdapter>
        </MemoryRouter>,
      ),
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "投資" })).toBeTruthy();
    });
    const investTab = screen.getByRole("button", { name: "投資" });
    await user.click(investTab);

    expect(screen.getByTestId("mobile-invest-cards")).toBeTruthy();
    expect(screen.getByTestId("month-report-invest-stats")).toBeTruthy();
  });

  it("renders both desktop table and mobile cards containers for bank tab", async () => {
    const user = userEvent.setup();
    render(
      withQueryClient(
        <MemoryRouter>
          <NuqsTestingAdapter>
            <LedgerPanel variant="page" />
          </NuqsTestingAdapter>
        </MemoryRouter>,
      ),
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "銀行" })).toBeTruthy();
    });
    const bankTab = screen.getByRole("button", { name: "銀行" });
    await user.click(bankTab);

    expect(screen.getByTestId("mobile-bank-cards")).toBeTruthy();
    expect(screen.getByTestId("month-report-bank-stats")).toBeTruthy();
  });

  it("renders 配息 tab pill after 投資 and switches to dividend report view", async () => {
    const user = userEvent.setup();
    render(
      withQueryClient(
        <MemoryRouter>
          <NuqsTestingAdapter>
            <LedgerPanel variant="page" />
          </NuqsTestingAdapter>
        </MemoryRouter>,
      ),
    );

    const buttons = await screen.findAllByRole("button");
    const labels = buttons.map((b) => b.textContent);
    const investIdx = labels.indexOf("投資");
    const divIdx = labels.indexOf("配息");
    expect(investIdx).toBeGreaterThan(-1);
    expect(divIdx).toBe(investIdx + 1);

    await user.click(screen.getByRole("button", { name: "配息" }));
    expect(await screen.findByText(/尚無配息紀錄/)).toBeInTheDocument();
  });

  it("renders 資產 tab pill after 配息 and switches to net worth history panel", async () => {
    const user = userEvent.setup();
    render(
      withQueryClient(
        <MemoryRouter>
          <NuqsTestingAdapter>
            <LedgerPanel variant="page" />
          </NuqsTestingAdapter>
        </MemoryRouter>,
      ),
    );

    const buttons = await screen.findAllByRole("button");
    const labels = buttons.map((b) => b.textContent);
    const divIdx = labels.indexOf("配息");
    const nwIdx = labels.indexOf("資產");
    expect(divIdx).toBeGreaterThan(-1);
    expect(nwIdx).toBe(divIdx + 1);

    await user.click(screen.getByRole("button", { name: "資產" }));
    expect(await screen.findByText("尚無淨資產歷史快照")).toBeInTheDocument();
  });

  it("opens quick CSV export dialog mapped to active tab and report year without disturbing existing matrix CSV button", async () => {
    const user = userEvent.setup();
    const expectedYear = `${new Date().getFullYear()} 年`;
    render(
      withQueryClient(
        <MemoryRouter>
          <NuqsTestingAdapter>
            <LedgerPanel variant="page" />
          </NuqsTestingAdapter>
        </MemoryRouter>,
      ),
    );

    // Existing matrix CSV export button remains intact
    expect(
      await screen.findByRole("button", { name: /匯出 CSV/ }),
    ).toBeInTheDocument();

    // Switch to 投資 tab -> 投資交易明細
    await user.click(screen.getByRole("button", { name: "投資" }));
    await user.click(screen.getByRole("button", { name: "明細匯出" }));

    const dialog = await screen.findByRole("dialog", {
      name: "個人 CSV 明細匯出",
    });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveTextContent("投資交易明細");
    expect(dialog).toHaveTextContent(expectedYear);

    await user.click(screen.getByRole("button", { name: "關閉明細匯出" }));
    expect(
      screen.queryByRole("dialog", { name: "個人 CSV 明細匯出" }),
    ).not.toBeInTheDocument();

    // Switch to 配息 tab -> 配息明細
    await user.click(screen.getByRole("button", { name: "配息" }));
    await user.click(screen.getByRole("button", { name: "明細匯出" }));

    const divDialog = await screen.findByRole("dialog", {
      name: "個人 CSV 明細匯出",
    });
    expect(divDialog).toHaveTextContent("配息明細");
    expect(divDialog).toHaveTextContent(expectedYear);
  });
});

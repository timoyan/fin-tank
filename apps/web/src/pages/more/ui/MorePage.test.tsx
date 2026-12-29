import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import MorePage from "@/pages/more";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";

const mockLogout = vi.fn();

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => ({
    user: { id: "u1", email: "test@example.com", nickname: "小明" },
    logout: mockLogout,
  }),
}));

vi.mock("@/widgets/schedule-workspace", () => ({
  default: ({ embedInMore }: { embedInMore?: boolean }) => (
    <div data-testid="schedule-panel">
      排程管理內容 (embed: {String(embedInMore)})
    </div>
  ),
}));

vi.mock("@/widgets/settings-drawer", () => ({
  SettingsPanel: ({
    hideHeader,
    variant,
  }: {
    hideHeader?: boolean;
    variant?: string;
  }) => (
    <div data-testid="settings-panel">
      管理設定面板 (hideHeader: {String(hideHeader)}, variant: {variant})
    </div>
  ),
}));

vi.mock("@/features/manage-exchange-rates", () => ({
  ExchangeRatePanel: ({
    hideHeader,
    variant,
  }: {
    hideHeader?: boolean;
    variant?: string;
  }) => (
    <div data-testid="rates-panel">
      匯率面板 (hideHeader: {String(hideHeader)}, variant: {variant})
    </div>
  ),
}));

function renderMorePage(searchParams: string | URLSearchParams = "") {
  const query =
    typeof searchParams === "string" && searchParams.includes("?")
      ? searchParams.slice(searchParams.indexOf("?"))
      : searchParams;
  return render(
    <NuqsTestingAdapter searchParams={query}>
      <MorePage />
    </NuqsTestingAdapter>,
  );
}

describe("MorePage", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders default 'account' tab with user profile and subnav tabs", () => {
    renderMorePage();

    // Verify subnav tabs exist
    const accountTab = screen.getByRole("button", { name: "帳號" });
    const scheduleTab = screen.getByRole("button", { name: "排程" });
    const settingsTab = screen.getByRole("button", { name: "設定" });
    const ratesTab = screen.getByRole("button", { name: "匯率" });

    expect(accountTab).toBeInTheDocument();
    expect(scheduleTab).toBeInTheDocument();
    expect(settingsTab).toBeInTheDocument();
    expect(ratesTab).toBeInTheDocument();

    // Default tab is 'account' and aria-pressed is true
    expect(accountTab).toHaveAttribute("aria-pressed", "true");
    expect(scheduleTab).toHaveAttribute("aria-pressed", "false");

    // Profile card displays user nickname and email
    expect(screen.getByText("小明")).toBeInTheDocument();
    expect(screen.getByText("test@example.com")).toBeInTheDocument();

    // Logout button is displayed
    expect(
      screen.getByRole("button", { name: "登出帳號" }),
    ).toBeInTheDocument();
  });

  it("switches to schedule, settings, and rates tabs on click without back button", async () => {
    const user = userEvent.setup();
    renderMorePage();

    // Switch to 排程
    await user.click(screen.getByRole("button", { name: "排程" }));
    expect(screen.getByRole("button", { name: "排程" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "帳號" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("schedule-panel")).toBeInTheDocument();
    expect(screen.queryByText("小明")).not.toBeInTheDocument();

    // Switch to 設定
    await user.click(screen.getByRole("button", { name: "設定" }));
    expect(screen.getByRole("button", { name: "設定" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(await screen.findByTestId("settings-panel")).toBeInTheDocument();
    expect(screen.getByText(/hideHeader: true/)).toBeInTheDocument();

    // Switch to 匯率
    await user.click(screen.getByRole("button", { name: "匯率" }));
    expect(screen.getByRole("button", { name: "匯率" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("rates-panel")).toBeInTheDocument();
    expect(screen.getByText(/hideHeader: true/)).toBeInTheDocument();

    // Switch back to 帳號
    await user.click(screen.getByRole("button", { name: "帳號" }));
    expect(screen.getByRole("button", { name: "帳號" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByText("小明")).toBeInTheDocument();
  });

  it("handles deep link /more?tab=rates directly", () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      rates: { rates: { USD: 32, JPY: 0.21 }, updated_at: 1 },
    });
    renderMorePage("/more?tab=rates");

    expect(screen.getByRole("button", { name: "匯率" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "帳號" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("rates-panel")).toBeInTheDocument();
  });

  it("falls back to 'account' tab when tab param is invalid", () => {
    renderMorePage("/more?tab=invalid_tab");

    expect(screen.getByRole("button", { name: "帳號" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByText("小明")).toBeInTheDocument();
  });

  it("triggers logout when clicking logout button in account tab", async () => {
    const user = userEvent.setup();
    renderMorePage();

    const logoutBtn = screen.getByRole("button", { name: "登出帳號" });
    await user.click(logoutBtn);
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });

  it("clears settingsTab when switching from settings to rates", async () => {
    const user = userEvent.setup();
    const urlEvents: Array<{ searchParams: URLSearchParams }> = [];
    render(
      <NuqsTestingAdapter
        searchParams="?tab=settings&settingsTab=categories"
        onUrlUpdate={(e) => {
          urlEvents.push({ searchParams: e.searchParams });
        }}
      >
        <MorePage />
      </NuqsTestingAdapter>,
    );

    expect(screen.getByRole("button", { name: "設定" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(await screen.findByTestId("settings-panel")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "匯率" }));

    expect(screen.getByRole("button", { name: "匯率" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("rates-panel")).toBeInTheDocument();
    const lastEvent = urlEvents[urlEvents.length - 1];
    expect(lastEvent.searchParams.get("tab")).toBe("rates");
    expect(lastEvent.searchParams.get("settingsTab")).toBeNull();
  });
});

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react-router/v7";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import DashboardPage from "@/pages/dashboard";
import MorePage from "@/pages/more";
import { withQueryClient } from "@/test/withQueryClient";
import MobileLayout from "@/widgets/mobile-shell";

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
  useApp: () => ({
    user: {
      id: "u1",
      email: "a@b.com",
      nickname: "測試用戶",
      created_at: 1,
    },
    logout: vi.fn(),
    isTouch: true,
    isMobile: true,
    isOnline: true,
    wsLive: false,
    syncStatus: "synced" as const,
    triggerSync: vi.fn(),
  }),
}));

describe("MobileLayout", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows sync, more tab, dashboard, and no hamburger", () => {
    render(
      withQueryClient(
        <MemoryRouter initialEntries={["/dashboard"]}>
          <NuqsAdapter>
            <Routes>
              <Route element={<MobileLayout />}>
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="more" element={<MorePage />} />
              </Route>
            </Routes>
          </NuqsAdapter>
        </MemoryRouter>,
      ),
    );

    expect(screen.getByText("Fin Tank")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /已同步/ })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "選單" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "匯率" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "工作區" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "總覽" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "個人" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "共享" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "更多" })).toHaveAttribute(
      "href",
      "/more",
    );
    expect(
      screen.queryByRole("link", { name: "排程" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "本月統計" })).toBeInTheDocument();
    expect(screen.queryByText("手機版開發中")).not.toBeInTheDocument();
  });

  it("opens more tabs with account schedule settings rates logout", async () => {
    const user = userEvent.setup();
    render(
      withQueryClient(
        <MemoryRouter initialEntries={["/dashboard"]}>
          <NuqsAdapter>
            <Routes>
              <Route element={<MobileLayout />}>
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="more" element={<MorePage />} />
              </Route>
            </Routes>
          </NuqsAdapter>
        </MemoryRouter>,
      ),
    );

    await user.click(screen.getByRole("link", { name: "更多" }));
    expect(screen.getByText("測試用戶")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "帳號" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "排程" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "設定" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "匯率" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "登出帳號" }),
    ).toBeInTheDocument();
  });

  it("renders update prompt in mobile layout when needRefresh is true", async () => {
    const { setNeedRefresh, setUpdateSwFn } = await import(
      "@/shared/lib/pwa/pwaUpdate"
    );
    const updateFn = vi.fn().mockResolvedValue(undefined);
    setUpdateSwFn(updateFn);
    setNeedRefresh(true);

    const user = userEvent.setup();
    render(
      withQueryClient(
        <MemoryRouter initialEntries={["/dashboard"]}>
          <NuqsAdapter>
            <Routes>
              <Route element={<MobileLayout />}>
                <Route path="dashboard" element={<DashboardPage />} />
              </Route>
            </Routes>
          </NuqsAdapter>
        </MemoryRouter>,
      ),
    );

    const updateBtn = screen.getByRole("button", { name: "點擊更新" });
    expect(updateBtn).toBeInTheDocument();
    await user.click(updateBtn);
    expect(updateFn).toHaveBeenCalledWith(true);

    setNeedRefresh(false);
  });
});

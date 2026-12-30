import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DashboardPage from "@/pages/dashboard";
import { useFinanceStore } from "@/shared/model/finance/financeStore";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { withQueryClient } from "@/test/withQueryClient";

const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

function jsonChain<T>(data: T) {
  return { json: () => Promise.resolve(data) };
}

function mockDashboardApis(recent?: { cash: unknown[]; invest: unknown[] }) {
  const y = new Date().getFullYear();
  get.mockImplementation((path: unknown) => {
    const p = String(path);
    if (p.includes("stats/recent")) {
      return jsonChain(recent ?? { cash: [], invest: [] });
    }
    if (p.includes("stats/net-worth")) {
      return jsonChain({
        tanks: 0,
        portfolio: 0,
        shared_books: 0,
        total: 0,
      });
    }
    return jsonChain({
      year: y,
      months: Array.from({ length: 12 }, (_, i) => ({
        month: `${y}-${String(i + 1).padStart(2, "0")}`,
        income_twd: 0,
        expense_twd: 0,
        net_twd: 0,
        by_category: [],
      })),
    });
  });
}

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => ({
    user: {
      id: "u1",
      email: "a@b.com",
      nickname: "測試用戶",
      created_at: 1,
    },
    logout: vi.fn(),
    isTouch: false,
    isMobile: false,
    isOnline: true,
    wsLive: false,
    syncStatus: "synced" as const,
    triggerSync: vi.fn(),
  }),
}));

function LocationProbe() {
  const loc = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="router-location">
        {`${loc.pathname}${loc.search}${loc.hash}`}
      </output>
      <button
        type="button"
        data-testid="nav-record-shortcut"
        onClick={() => navigate("/dashboard?action=record")}
      >
        shortcut
      </button>
    </>
  );
}

function renderDashboard(initialEntries: string[] = ["/dashboard"]) {
  return render(
    withQueryClient(
      <MemoryRouter initialEntries={initialEntries}>
        <DashboardPage />
        <LocationProbe />
      </MemoryRouter>,
    ),
  );
}

describe("DashboardPage", () => {
  beforeEach(() => {
    get.mockReset();
    mockDashboardApis();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      transactions: [],
      ledgers: [],
      portfolioBooks: [],
      portfolioMembers: [],
      portfolioCapitalEvents: [],
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("shows recent cash and current-month invest in the unified activity table with filter tabs", async () => {
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    mockDashboardApis({
      cash: [
        {
          id: "cash1",
          date: `${month}-10`,
          amount: -80,
          currency: "TWD",
          category_id: "c1",
          category_name: "餐飲",
          description: "午餐支出",
          kind: "cash",
        },
      ],
      invest: [
        {
          id: "buy1",
          date: `${month}-09`,
          amount: -1000,
          currency: "TWD",
          kind: "buy",
          kind_label: "買入",
          instrument_label: "0050 元大台灣50",
          quantity: 10,
        },
        {
          id: "div1",
          date: "2026-08-08",
          amount: 50,
          currency: "TWD",
          kind: "dividend",
          kind_label: "配息",
          instrument_label: "0050 元大台灣50",
          quantity: null,
        },
      ],
    });
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      categories: [
        {
          id: "c1",
          name: "餐飲",
          type: "expense",
          group_id: "g1",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      transactions: [],
      instruments: [],
      positions: [],
    });
    renderDashboard();

    const table = screen.getByRole("table", { name: "本月交易流水與投資活動" });

    await waitFor(() => {
      expect(within(table).getByText(/午餐支出/)).toBeInTheDocument();
      expect(within(table).getByText(/買入 0050/)).toBeInTheDocument();
    });
    expect(within(table).queryByText(/配息/)).toBeNull();
    expect(screen.getByRole("tab", { name: "全部" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "投資" })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "近期交易流水" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "近期投資流水" }),
    ).not.toBeInTheDocument();
  });

  it("shows an empty month table when there is no cash", async () => {
    renderDashboard();
    await waitFor(() => {
      expect(screen.getByText("本月尚無交易")).toBeInTheDocument();
    });
    expect(screen.queryByText("尚無交易")).not.toBeInTheDocument();
    expect(screen.queryByText("尚無投資流水")).not.toBeInTheDocument();
  });

  it("lists active shared books in the side panel with amounts", () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      rates: { rates: { USD: 0.03125 }, updated_at: 1 },
      portfolioBooks: [
        {
          id: "book1",
          name: "家庭投資簿",
          currency: "TWD",
          status: "open",
          owner_user_id: "u1",
          sharing_paused: 0,
          sharing_paused_at: null,
          updated_at: 20,
          is_deleted: 0,
        },
        {
          id: "book_usd",
          name: "美股",
          currency: "USD",
          status: "open",
          owner_user_id: "u1",
          sharing_paused: 0,
          sharing_paused_at: null,
          updated_at: 10,
          is_deleted: 0,
        },
      ],
      portfolioMembers: [
        {
          book_id: "book1",
          user_id: "u1",
          role: "owner",
          nickname: "小明",
          updated_at: 1,
        },
        {
          book_id: "book1",
          user_id: "u2",
          role: "editor",
          nickname: "小華",
          updated_at: 1,
        },
        {
          book_id: "book_usd",
          user_id: "u1",
          role: "owner",
          nickname: "本人",
          updated_at: 1,
        },
      ],
      portfolioCapitalEvents: [
        {
          id: "ce1",
          book_id: "book1",
          kind: "contribute",
          member_user_id: "u1",
          participant_id: null,
          amount: 1500,
          currency: "TWD",
          note: null,
          created_by: "u1",
          date: "2026-01-01",
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "ce2",
          book_id: "book1",
          kind: "contribute",
          member_user_id: "u2",
          participant_id: null,
          amount: 500,
          currency: "TWD",
          note: null,
          created_by: "u1",
          date: "2026-01-01",
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "ce3",
          book_id: "book_usd",
          kind: "contribute",
          member_user_id: "u1",
          participant_id: null,
          amount: 10,
          currency: "USD",
          note: null,
          created_by: "u1",
          date: "2026-01-01",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    renderDashboard();

    const shared = screen.getByRole("complementary", { name: "共享" });
    expect(
      within(shared).getByRole("heading", { name: "共享", level: 2 }),
    ).toBeInTheDocument();
    expect(
      within(shared).getByRole("heading", { name: "共享投資", level: 3 }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /家庭投資簿/ })).toHaveAttribute(
      "href",
      "/share?book=book1",
    );
    expect(screen.getByRole("link", { name: /美股/ })).toHaveAttribute(
      "href",
      "/share?book=book_usd",
    );
    expect(within(shared).getByText("NT$ 2,000")).toBeInTheDocument();
    expect(within(shared).getByText(/US\$ 10/)).toBeInTheDocument();
    expect(screen.queryByText(/小明/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "其他水箱" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /共享投資 →/ }),
    ).not.toBeInTheDocument();
  });

  it("shows empty shared copy when there are no books", async () => {
    renderDashboard();
    expect(await screen.findByText("尚無進行中的共享")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "共享投資" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "共享帳本" }),
    ).not.toBeInTheDocument();
  });

  it("lists this month newest first and shows category and tank columns", () => {
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const tx = (id: string, day: string, description: string) => ({
      id,
      date: `${month}-${day}`,
      category_id: "c1",
      amount: -10,
      source_funding_id: "cash",
      dest_funding_id: null,
      description,
      currency: "TWD" as const,
      exchange_rate: 1,
      updated_at: 1,
      is_deleted: 0,
    });
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      transactions: [
        tx("early", "02", "較早的一筆"),
        tx("late", "20", "較近的一筆"),
      ],
    });
    renderDashboard();
    const table = screen.getByRole("table", { name: "本月交易流水與投資活動" });
    const body = within(table).getAllByRole("row").slice(1);
    expect(body[0]).toHaveTextContent("較近的一筆");
    expect(body[1]).toHaveTextContent("較早的一筆");
    expect(
      within(table).getByRole("columnheader", { name: "科目" }),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole("columnheader", { name: "水箱" }),
    ).toBeInTheDocument();
  });

  it("shows month KPIs, personal net worth, and opens record", async () => {
    renderDashboard();
    const kpis = screen.getByRole("group", { name: "本月統計" });
    expect(within(kpis).getByText("個人淨資產")).toBeInTheDocument();
    expect(within(kpis).getByText("收入")).toBeInTheDocument();
    expect(within(kpis).getByText("支出")).toBeInTheDocument();
    expect(within(kpis).getByText("結餘")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "本月交易流水" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "日期" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "科目" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "水箱" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("已同步")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "本月收支" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /查看匯率表/ }),
    ).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "記帳" }));
    expect(await screen.findByText(/新增紀錄/)).toBeInTheDocument();
  });

  it("month table does not drive a tank detail panel", async () => {
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      fundingLocations: [
        {
          id: "cash",
          name: "現金",
          kind: "cash",
          bank_id: null,
          currency: "TWD",
          balance: 1000,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      categories: [
        {
          id: "c1",
          name: "餐飲",
          type: "expense",
          group_id: "g1",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      transactions: [
        {
          id: "tx1",
          date: `${month}-15`,
          category_id: "c1",
          amount: -80,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: "午餐支出",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    renderDashboard();
    const table = screen.getByRole("table", { name: "本月交易流水與投資活動" });
    await waitFor(() => {
      expect(within(table).getByText("午餐支出")).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("complementary", { name: "水箱檢視" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("其他水箱")).not.toBeInTheDocument();
    expect(
      screen.getByRole("complementary", { name: "共享" }),
    ).toBeInTheDocument();
  });

  it("auto-opens transaction drawer on /dashboard?action=record and clears action while keeping sibling params and hash", async () => {
    const user = userEvent.setup();
    renderDashboard(["/dashboard?action=record&drawer=rates#section"]);

    expect(
      await screen.findByRole("heading", { name: /新增紀錄/ }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId("router-location")).toHaveTextContent(
        "/dashboard?drawer=rates#section",
      );
    });

    await user.click(screen.getByRole("button", { name: "關閉" }));
    await waitFor(() => {
      expect(
        screen.queryByRole("heading", { name: /新增紀錄/ }),
      ).not.toBeInTheDocument();
    });

    await user.click(screen.getByTestId("nav-record-shortcut"));
    expect(
      await screen.findByRole("heading", { name: /新增紀錄/ }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId("router-location")).toHaveTextContent(
        "/dashboard",
      );
    });
  });

  it("ignores invalid action query param on /dashboard", async () => {
    renderDashboard(["/dashboard?action=invalid"]);
    await waitFor(() => {
      expect(screen.getByTestId("router-location")).toHaveTextContent(
        "/dashboard?action=invalid",
      );
    });
    expect(
      screen.queryByRole("heading", { name: /新增紀錄/ }),
    ).not.toBeInTheDocument();
  });
});

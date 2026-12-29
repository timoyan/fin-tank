import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AMOUNTS_VISIBLE_KEY } from "@/shared/lib/displayMoney";
import type { NetWorthSnapshotRecord } from "@/shared/model/finance/netWorthHistory";
import { NetWorthHistoryPanel } from "./NetWorthHistoryPanel";

const mockHookState = {
  snapshots: [] as NetWorthSnapshotRecord[],
  currentMonth: "2026-12",
  loading: false,
  error: null as string | null,
  mutating: false,
  refreshCurrentMonth: vi.fn(),
  upsertSnapshot: vi.fn(),
  deleteSnapshot: vi.fn(),
  clearError: vi.fn(),
};

vi.mock("@/shared/lib/useNetWorthHistoryQuery", () => ({
  useNetWorthHistoryQuery: () => mockHookState,
}));

function makeSnap(
  year_month: string,
  tanks_twd: number,
  portfolio_twd: number,
  shared_books_twd: number,
  loans_twd: number,
  source: "auto" | "manual" = "auto",
): NetWorthSnapshotRecord {
  const total_twd = tanks_twd + portfolio_twd + shared_books_twd;
  return {
    year_month,
    tanks_twd,
    portfolio_twd,
    shared_books_twd,
    loans_twd,
    total_twd,
    net_after_loans_twd: total_twd - loans_twd,
    source,
    captured_at: 1796000000000,
  };
}

describe("NetWorthHistoryPanel", () => {
  beforeEach(() => {
    localStorage.removeItem(AMOUNTS_VISIBLE_KEY);
    mockHookState.snapshots = [
      makeSnap("2026-01", 100000, 50000, 0, 20000, "manual"),
      makeSnap("2026-11", 120000, 80000, 10000, 15000, "auto"),
      makeSnap("2026-12", 150000, 100000, 20000, 10000, "auto"),
    ];
    mockHookState.currentMonth = "2026-12";
    mockHookState.loading = false;
    mockHookState.error = null;
    mockHookState.mutating = false;
    mockHookState.refreshCurrentMonth = vi.fn().mockResolvedValue({});
    mockHookState.upsertSnapshot = vi.fn().mockResolvedValue({});
    mockHookState.deleteSnapshot = vi.fn().mockResolvedValue({});
    mockHookState.clearError = vi.fn();
  });

  afterEach(() => {
    localStorage.removeItem(AMOUNTS_VISIBLE_KEY);
  });

  it("renders KPIs, chart, allocation, list, and toggles deduct loans", () => {
    render(<NetWorthHistoryPanel />);

    expect(screen.getByText("最新淨資產")).toBeInTheDocument();
    // Latest total = 150000 + 100000 + 20000 = 270,000
    expect(screen.getAllByText(/270,000/).length).toBeGreaterThan(0);

    const toggle = screen.getByRole("checkbox", {
      name: /扣除貸款餘額/,
    });
    fireEvent.click(toggle);
    expect(screen.getByText("最新扣債淨值")).toBeInTheDocument();
    // Latest net after loans = 270,000 - 10,000 = 260,000
    expect(screen.getAllByText(/260,000/).length).toBeGreaterThan(0);
  });

  it("masks all money amounts when global amounts visibility is hidden", () => {
    localStorage.setItem(AMOUNTS_VISIBLE_KEY, "0");
    render(<NetWorthHistoryPanel />);

    expect(screen.queryByText(/270,000/)).not.toBeInTheDocument();
    expect(screen.getAllByText(/•••••/).length).toBeGreaterThan(0);
  });

  it("hides deduct loans toggle when no snapshots have loans", () => {
    mockHookState.snapshots = [
      makeSnap("2026-11", 100000, 0, 0, 0),
      makeSnap("2026-12", 120000, 0, 0, 0),
    ];
    render(<NetWorthHistoryPanel />);
    expect(
      screen.queryByRole("checkbox", { name: /扣除貸款餘額/ }),
    ).not.toBeInTheDocument();
  });

  it("triggers refresh, manual create, and delete confirmation", async () => {
    render(<NetWorthHistoryPanel />);

    fireEvent.click(screen.getByRole("button", { name: "立即更新本月快照" }));
    expect(mockHookState.refreshCurrentMonth).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "補登歷史快照" }));
    expect(
      screen.getByRole("dialog", { name: "補登淨資產快照" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("form", { name: "補登淨資產快照" }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("月份（YYYY-MM）"), {
      target: { value: "2026-08" },
    });
    fireEvent.change(screen.getByLabelText("資產型水箱（TWD）"), {
      target: { value: "90000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "儲存快照" }));
    await waitFor(() => {
      expect(mockHookState.upsertSnapshot).toHaveBeenCalledWith("2026-08", {
        tanks_twd: 90000,
        portfolio_twd: 0,
        shared_books_twd: 0,
        loans_twd: 0,
      });
    });

    // Delete first row button (desktop table / mobile card both have label)
    const deleteButtons = screen.getAllByRole("button", {
      name: "刪除 2026-01",
    });
    fireEvent.click(deleteButtons[0]);
    expect(
      screen.getByRole("dialog", { name: "確認刪除快照" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "確認刪除" }));
    await waitFor(() => {
      expect(mockHookState.deleteSnapshot).toHaveBeenCalledWith("2026-01");
    });
  });

  it("shows single-point guidance when only one snapshot exists", () => {
    mockHookState.snapshots = [makeSnap("2026-12", 100000, 50000, 0, 0)];
    render(<NetWorthHistoryPanel />);
    expect(
      screen.getByText(/再累積 1 個月（或補登歷史月份）即可繪製趨勢線/),
    ).toBeInTheDocument();
  });

  it("shows empty state with cron guidance and first-time capture label when no snapshots exist", () => {
    mockHookState.snapshots = [];
    render(<NetWorthHistoryPanel />);
    expect(screen.getByText("尚無淨資產歷史快照")).toBeInTheDocument();
    expect(
      screen.getByText(/每月 1 號 00:05（台北時間）自動封存上個月淨資產快照/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "立即拍攝本月快照" }),
    ).toBeInTheDocument();
  });

  it("resets form inputs when switching directly from editing one month to another", () => {
    render(<NetWorthHistoryPanel />);

    fireEvent.click(screen.getAllByRole("button", { name: "編輯 2026-12" })[0]);
    expect(
      screen.getByRole("dialog", { name: "編輯淨資產快照" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("月份（YYYY-MM）")).toHaveValue("2026-12");
    expect(screen.getByLabelText("資產型水箱（TWD）")).toHaveValue(150000);

    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(
      screen.queryByRole("dialog", { name: "編輯淨資產快照" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "編輯 2026-01" })[0]);
    expect(screen.getByLabelText("月份（YYYY-MM）")).toHaveValue("2026-01");
    expect(screen.getByLabelText("資產型水箱（TWD）")).toHaveValue(100000);

    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    fireEvent.click(screen.getByRole("button", { name: "補登歷史快照" }));
    expect(screen.getByLabelText("月份（YYYY-MM）")).toHaveValue("2026-12");
    expect(screen.getByLabelText("資產型水箱（TWD）")).toHaveValue(0);
  });

  it("handles rejected mutations without leaking unhandled rejections and shows errors inside open dialogs", async () => {
    mockHookState.refreshCurrentMonth = vi
      .fn()
      .mockRejectedValue(new Error("refresh fail"));
    mockHookState.upsertSnapshot = vi
      .fn()
      .mockRejectedValue(new Error("upsert fail"));
    mockHookState.deleteSnapshot = vi
      .fn()
      .mockRejectedValue(new Error("delete fail"));
    mockHookState.error = "操作失敗，請稍後再試";

    render(<NetWorthHistoryPanel />);
    expect(screen.getByRole("alert")).toHaveTextContent("操作失敗，請稍後再試");

    // Refresh failure swallowed cleanly
    fireEvent.click(screen.getByRole("button", { name: "立即更新本月快照" }));
    await waitFor(() => {
      expect(mockHookState.refreshCurrentMonth).toHaveBeenCalledTimes(1);
    });

    // Upsert failure keeps dialog open and renders error inside it
    fireEvent.click(screen.getByRole("button", { name: "補登歷史快照" }));
    const createDialog = screen.getByRole("dialog", { name: "補登淨資產快照" });
    expect(within(createDialog).getByRole("alert")).toHaveTextContent(
      "操作失敗，請稍後再試",
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "儲存快照" }));
    await waitFor(() => {
      expect(mockHookState.upsertSnapshot).toHaveBeenCalledTimes(1);
    });
    expect(createDialog).toBeInTheDocument();

    // Cancel closes dialog, then delete failure keeps confirm dialog open with error inside
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    fireEvent.click(screen.getAllByRole("button", { name: "刪除 2026-01" })[0]);
    const deleteDialog = screen.getByRole("dialog", { name: "確認刪除快照" });
    expect(within(deleteDialog).getByRole("alert")).toHaveTextContent(
      "操作失敗，請稍後再試",
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "確認刪除" }));
    await waitFor(() => {
      expect(mockHookState.deleteSnapshot).toHaveBeenCalledWith("2026-01");
    });
    expect(deleteDialog).toBeInTheDocument();
  });
});

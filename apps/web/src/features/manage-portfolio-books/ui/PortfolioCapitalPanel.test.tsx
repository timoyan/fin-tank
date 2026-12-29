import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthUser } from "@/shared/auth/authApi";
import { setLocale } from "@/shared/i18n";
import { useFinanceStore } from "@/shared/model/finance/financeStore";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import {
  createQueryClientWrapper,
  withQueryClient,
} from "@/test/withQueryClient";
import PortfolioCapitalPanel from "./PortfolioCapitalPanel";

const useAppMock = vi.fn();
const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => useAppMock(),
}));

const TEST_USER: AuthUser = {
  id: "user-1",
  email: "tester@example.com",
  nickname: "Tester",
};

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

describe("PortfolioCapitalPanel (Mobile Tab Switching)", () => {
  beforeEach(() => {
    get.mockReset();
    get.mockReturnValue(jsonChain({}));
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      portfolioBooks: [
        {
          id: "book-1",
          name: "美股",
          currency: "USD",
          owner_user_id: "user-1",
          status: "open",
          sharing_paused: 0,
          sharing_paused_at: null,
          is_deleted: 0,
          updated_at: 1,
        },
      ],
      portfolioMembers: [
        {
          book_id: "book-1",
          user_id: "user-1",
          role: "owner",
          nickname: "Tester",
          updated_at: 1,
        },
      ],
      portfolioCapitalEvents: [
        {
          id: "ev-1",
          book_id: "book-1",
          kind: "contribute",
          amount: 5000,
          currency: "USD",
          date: "2026-08-01",
          member_user_id: "user-1",
          participant_id: null,
          note: "首期注資",
          created_by: "user-1",
          is_deleted: 0,
          updated_at: 1,
        },
      ],
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("renders 總覽, 明細, 月統計 tabs on mobile and switches content", async () => {
    useAppMock.mockReturnValue({ isMobile: true, user: { id: "user-1" } });
    const user = userEvent.setup();

    render(
      withQueryClient(
        <PortfolioCapitalPanel bookId="book-1" user={TEST_USER} />,
      ),
    );

    // Check tab buttons exist
    const overviewTab = screen.getByRole("tab", { name: "總覽" });
    const detailsTab = screen.getByRole("tab", { name: "明細" });
    const monthlyTab = screen.getByRole("tab", { name: "月統計" });

    expect(overviewTab).toBeDefined();
    expect(detailsTab).toBeDefined();
    expect(monthlyTab).toBeDefined();

    // Default is 總覽 (overview)
    expect(overviewTab.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Tester")).toBeDefined();

    // Switch to 明細 (details)
    await user.click(detailsTab);
    expect(detailsTab.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("首期注資")).toBeDefined();

    // Switch to 月統計 (monthly)
    await user.click(monthlyTab);
    expect(monthlyTab.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("2026-08")).toBeDefined();
    expect(screen.getByText("期末淨值:")).toBeDefined();
  });

  it("renders PortfolioCapitalEntryDialog when capitalEntryOpen is true", async () => {
    useAppMock.mockReturnValue({ isMobile: true, user: { id: "user-1" } });
    const user = userEvent.setup();
    const onOpenChange = vi.fn();

    render(
      withQueryClient(
        <PortfolioCapitalPanel
          bookId="book-1"
          user={TEST_USER}
          capitalEntryOpen={true}
          onCapitalEntryOpenChange={onOpenChange}
        />,
      ),
    );

    expect(screen.getByRole("dialog", { name: "記一筆資本" })).toBeDefined();

    const closeBtn = screen.getByRole("button", { name: "關閉" });
    await user.click(closeBtn);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("renders desktop dual-section view when isMobile is false", () => {
    useAppMock.mockReturnValue({ isMobile: false, user: { id: "user-1" } });

    render(
      withQueryClient(
        <PortfolioCapitalPanel bookId="book-1" user={TEST_USER} />,
      ),
    );

    // On desktop, 總覽 tab button should not be present
    expect(screen.queryByRole("tab", { name: "總覽" })).toBeNull();
    // Sub-section tabs should be present
    expect(screen.getByRole("tab", { name: "明細" })).toBeDefined();
    expect(screen.getByRole("tab", { name: "月統計" })).toBeDefined();
  });

  it("switches mobile tabs live to en while preserving party names verbatim", async () => {
    useAppMock.mockReturnValue({ isMobile: true, user: { id: "user-1" } });

    render(
      withQueryClient(
        <PortfolioCapitalPanel bookId="book-1" user={TEST_USER} />,
      ),
    );

    expect(screen.getByRole("tab", { name: "總覽" })).toBeDefined();
    expect(screen.getByText("Tester")).toBeDefined();

    await act(async () => {
      await setLocale("en");
    });

    expect(screen.getByRole("tab", { name: "Overview" })).toBeDefined();
    expect(screen.getByRole("tab", { name: "Entries" })).toBeDefined();
    expect(screen.getByRole("tab", { name: "Monthly stats" })).toBeDefined();
    expect(screen.getByText("Tester")).toBeDefined();
  });
});

describe("PortfolioCapitalPanel shared reads", () => {
  beforeEach(() => {
    get.mockReset();
    useAppMock.mockReturnValue({ isMobile: true, user: { id: "user-1" } });
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      portfolioBooks: [
        {
          id: "book-1",
          name: "美股",
          currency: "USD",
          owner_user_id: "user-1",
          status: "open",
          sharing_paused: 0,
          sharing_paused_at: null,
          is_deleted: 0,
          updated_at: 1,
        },
      ],
      portfolioMembers: [
        {
          book_id: "book-1",
          user_id: "user-1",
          role: "owner",
          nickname: "Tester",
          updated_at: 1,
        },
      ],
      portfolioCapitalEvents: [],
    });
  });

  afterEach(() => {
    cleanup();
  });

  function serverCapitalEvents(note: string) {
    return {
      portfolioCapitalEvents: [
        {
          id: "ev-server",
          book_id: "book-1",
          kind: "contribute",
          member_user_id: "user-1",
          participant_id: null,
          amount: 5000,
          currency: "USD",
          note,
          created_by: "user-1",
          date: "2026-08-01",
          updated_at: 10,
          is_deleted: 0,
        },
      ],
    };
  }

  it("renders capital events from GET /api/portfolio-books/:id/capital-events", async () => {
    get.mockReturnValue(jsonChain(serverCapitalEvents("伺服器注資")));
    const user = userEvent.setup();

    render(
      withQueryClient(
        <PortfolioCapitalPanel bookId="book-1" user={TEST_USER} />,
      ),
    );

    await user.click(screen.getByRole("tab", { name: "明細" }));
    await waitFor(() => {
      expect(screen.getByText("伺服器注資")).toBeDefined();
    });
    expect(get).toHaveBeenCalledWith("portfolio-books/book-1/capital-events");
  });

  it("keeps the last good rows visible across a refetch", async () => {
    get.mockReturnValue(jsonChain(serverCapitalEvents("伺服器注資")));
    const user = userEvent.setup();
    const Wrapper = createQueryClientWrapper();
    const panel = <PortfolioCapitalPanel bookId="book-1" user={TEST_USER} />;

    const { rerender } = render(<Wrapper>{panel}</Wrapper>);

    await user.click(screen.getByRole("tab", { name: "明細" }));
    await waitFor(() => expect(screen.getByText("伺服器注資")).toBeDefined());

    get.mockImplementation(() => ({
      json: vi.fn(() => new Promise(() => {})),
    }));
    rerender(<Wrapper>{panel}</Wrapper>);

    expect(screen.getByText("伺服器注資")).toBeDefined();
  });

  it("uses USD from portfolio-books API when the store has no book shell", async () => {
    const { setPersonalReadsReady } = await import(
      "@/shared/lib/personalReadsGate"
    );
    setPersonalReadsReady(true);
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      portfolioBooks: [],
      portfolioMembers: [
        {
          book_id: "book-1",
          user_id: "user-1",
          role: "owner",
          nickname: "Tester",
          updated_at: 1,
        },
      ],
      portfolioCapitalEvents: [],
    });
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p === "portfolio-books") {
        return jsonChain({
          portfolioBooks: [
            {
              id: "book-1",
              name: "美股",
              currency: "USD",
              owner_user_id: "user-1",
              status: "open",
              sharing_paused: 0,
              sharing_paused_at: null,
              is_deleted: 0,
              updated_at: 10,
            },
          ],
        });
      }
      if (p.includes("capital-events")) {
        return jsonChain(serverCapitalEvents("API注資"));
      }
      return jsonChain({});
    });
    useAppMock.mockReturnValue({ isMobile: false, user: { id: "user-1" } });

    render(
      withQueryClient(
        <PortfolioCapitalPanel bookId="book-1" user={TEST_USER} />,
      ),
    );

    await waitFor(() => {
      expect(screen.getAllByText(/US\$/).length).toBeGreaterThan(0);
    });
    expect(screen.queryByText(/NT\$/)).toBeNull();
    setPersonalReadsReady(false);
  });
});

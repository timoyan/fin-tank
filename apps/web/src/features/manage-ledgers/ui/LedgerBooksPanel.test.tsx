import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LedgerBooksPanel from "@/features/manage-ledgers/ui/LedgerBooksPanel";
import { setLocale } from "@/shared/i18n";
import { setPersonalReadsReady } from "@/shared/lib/personalReadsGate";
import { setShareLedgerReadsReady } from "@/shared/lib/shareLedgerReadsGate";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";
import { createQueryClientWrapper } from "@/test/withQueryClient";

const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => ({
    user: { id: "u1", nickname: "測試" },
    triggerSync: vi.fn(),
    isMobile: false,
  }),
}));

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

function openLedger(
  id: string,
  name: string,
  start: string,
  updatedAt: number,
  status: "open" | "closed" = "open",
) {
  return {
    id,
    name,
    start_date: start,
    end_date: null as string | null,
    note: null as string | null,
    status,
    owner_user_id: "u1",
    sharing_paused: 0 as const,
    sharing_paused_at: null as number | null,
    updated_at: updatedAt,
    is_deleted: 0 as const,
  };
}

function wrapperFor(path = "/") {
  const QueryWrapper = createQueryClientWrapper();
  return ({ children }: { children: ReactNode }) => (
    <QueryWrapper>
      <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
    </QueryWrapper>
  );
}

describe("LedgerBooksPanel", () => {
  beforeEach(() => {
    setPersonalReadsReady(true);
    setShareLedgerReadsReady(true);
    get.mockReset();
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p === "ledgers") {
        return jsonChain({
          ledgers: [
            openLedger("L-server", "伺服器帳本", "2026-06-01", 10),
            openLedger("L-closed", "已關閉", "2026-05-01", 8, "closed"),
          ],
        });
      }
      if (p.includes("/expenses")) return jsonChain({ expenses: [] });
      if (p.includes("/members")) return jsonChain({ members: [] });
      return jsonChain({});
    });
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ledgers: [openLedger("L-local", "本地新建", "2026-07-01", 20)],
    });
  });

  afterEach(() => {
    cleanup();
    setPersonalReadsReady(false);
    setShareLedgerReadsReady(false);
  });

  it("shows merged open ledgers, hides closed, keeps store-only create", async () => {
    const user = userEvent.setup();
    const onCreateNew = vi.fn();
    const onSelectLedger = vi.fn();
    render(
      <LedgerBooksPanel
        onCreateNew={onCreateNew}
        onSelectLedger={onSelectLedger}
      />,
      { wrapper: wrapperFor("/share") },
    );

    await waitFor(() => {
      expect(screen.getByText("本地新建")).toBeInTheDocument();
      expect(screen.getByText("伺服器帳本")).toBeInTheDocument();
    });
    expect(screen.queryByText("已關閉")).toBeNull();

    await user.click(screen.getByRole("button", { name: "新增" }));
    expect(onCreateNew).toHaveBeenCalled();

    await user.click(screen.getByText("本地新建"));
    expect(onSelectLedger).toHaveBeenCalledWith("L-local");
  });

  it("skips expenses preview for the selected ledger", async () => {
    render(
      <LedgerBooksPanel selectedLedgerId="L-server" onSelectLedger={vi.fn()} />,
      { wrapper: wrapperFor("/share") },
    );

    await waitFor(() => {
      expect(screen.getByText("伺服器帳本")).toBeInTheDocument();
    });

    const expensePaths = get.mock.calls
      .map((c) => String(c[0]))
      .filter((p) => p.includes("/expenses"));
    // Selected book uses the infinite key (no preview race); unselected may still preview.
    expect(
      expensePaths.filter((p) => p.includes("ledgers/L-server/expenses")),
    ).toHaveLength(1);
    expect(
      expensePaths.some((p) => p.includes("ledgers/L-local/expenses")),
    ).toBe(true);
  });

  it("switches to closed ledgers filter and selects a closed ledger", async () => {
    const user = userEvent.setup();
    const onSelectLedger = vi.fn();
    render(<LedgerBooksPanel onSelectLedger={onSelectLedger} />, {
      wrapper: wrapperFor("/share"),
    });

    await waitFor(() => {
      expect(screen.getByText("伺服器帳本")).toBeInTheDocument();
    });
    expect(screen.queryByText("已關閉")).toBeNull();

    await user.click(screen.getByRole("button", { name: /已關閉帳本/ }));

    const closedMatches = await screen.findAllByText("已關閉");
    expect(closedMatches.length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("伺服器帳本")).toBeNull();

    await user.click(closedMatches[0]);
    expect(onSelectLedger).toHaveBeenCalledWith("L-closed");
  });

  it("switches UI chrome live to en while preserving user-authored ledger names verbatim", async () => {
    render(<LedgerBooksPanel onSelectLedger={vi.fn()} />, {
      wrapper: wrapperFor("/share"),
    });

    await waitFor(() => {
      expect(screen.getByText("伺服器帳本")).toBeInTheDocument();
      expect(screen.getByText("共享帳本")).toBeInTheDocument();
    });

    await act(async () => {
      await setLocale("en");
    });

    expect(screen.getByText("Shared Ledgers")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Active (2)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Closed ledgers (1)" }),
    ).toBeInTheDocument();
    // User-authored ledger names stay verbatim
    expect(screen.getByText("伺服器帳本")).toBeInTheDocument();
    expect(screen.getByText("本地新建")).toBeInTheDocument();
  });
});

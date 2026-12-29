import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PortfolioBooksPanel from "@/features/manage-portfolio-books/ui/PortfolioBooksPanel";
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

function makeBook(
  id: string,
  name: string,
  updatedAt: number,
  status: "open" | "closed" = "open",
) {
  return {
    id,
    name,
    currency: "TWD" as const,
    status,
    owner_user_id: "u1",
    sharing_paused: 0 as const,
    sharing_paused_at: null as number | null,
    updated_at: updatedAt,
    is_deleted: 0 as const,
  };
}

function wrapperFor(path = "/share?tab=portfolio") {
  const QueryWrapper = createQueryClientWrapper();
  return ({ children }: { children: ReactNode }) => (
    <QueryWrapper>
      <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
    </QueryWrapper>
  );
}

describe("PortfolioBooksPanel", () => {
  beforeEach(() => {
    setPersonalReadsReady(true);
    setShareLedgerReadsReady(true);
    get.mockReset();
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p === "portfolio-books") {
        return jsonChain({
          portfolioBooks: [
            makeBook("B-open", "進行中投資簿", 20, "open"),
            makeBook("B-closed", "封存投資簿", 10, "closed"),
          ],
        });
      }
      if (p.includes("/members")) return jsonChain({ members: [] });
      return jsonChain({});
    });
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
    });
  });

  afterEach(() => {
    cleanup();
    setPersonalReadsReady(false);
    setShareLedgerReadsReady(false);
  });

  it("shows open books by default and switches to closed portfolio books", async () => {
    const user = userEvent.setup();
    const onSelectBook = vi.fn();
    render(<PortfolioBooksPanel onSelectBook={onSelectBook} />, {
      wrapper: wrapperFor(),
    });

    await waitFor(() => {
      expect(screen.getByText("進行中投資簿")).toBeInTheDocument();
    });
    expect(screen.queryByText("封存投資簿")).toBeNull();

    await user.click(screen.getByRole("button", { name: /已關閉投資簿/ }));

    expect(await screen.findByText("封存投資簿")).toBeInTheDocument();
    expect(screen.queryByText("進行中投資簿")).toBeNull();

    await user.click(screen.getByText("封存投資簿"));
    expect(onSelectBook).toHaveBeenCalledWith("B-closed");
  });

  it("switches UI chrome live to en while preserving user-authored book names verbatim", async () => {
    render(<PortfolioBooksPanel onSelectBook={vi.fn()} />, {
      wrapper: wrapperFor(),
    });

    await waitFor(() => {
      expect(screen.getByText("進行中投資簿")).toBeInTheDocument();
      expect(screen.getByText("共享投資簿")).toBeInTheDocument();
    });

    await act(async () => {
      await setLocale("en");
    });

    expect(screen.getByText("Shared Portfolio Books")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Active (1)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Closed books (1)" }),
    ).toBeInTheDocument();
    // User-authored book name stays verbatim
    expect(screen.getByText("進行中投資簿")).toBeInTheDocument();
  });
});

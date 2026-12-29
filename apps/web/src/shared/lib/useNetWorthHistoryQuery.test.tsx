import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NetWorthSnapshotRecord } from "@/shared/model/finance/netWorthHistory";
import { useNetWorthHistoryQuery } from "./useNetWorthHistoryQuery";

const apiMock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("@/shared/api/apiClient", () => ({
  api: apiMock,
}));

vi.mock("@/shared/lib/personalReadsGate", () => ({
  usePersonalReadsEnabled: () => true,
}));

function makeSnapshot(
  year_month: string,
  tanks_twd: number,
  source: "auto" | "manual" = "auto",
): NetWorthSnapshotRecord {
  return {
    year_month,
    tanks_twd,
    portfolio_twd: 0,
    shared_books_twd: 0,
    loans_twd: 0,
    total_twd: tanks_twd,
    net_after_loans_twd: tanks_twd,
    source,
    captured_at: 1796000000000,
  };
}

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

describe("useNetWorthHistoryQuery cache updates", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMock.get.mockReturnValue({
      json: () =>
        Promise.resolve({
          current_month: "2026-12",
          snapshots: [
            makeSnapshot("2026-11", 100000, "manual"),
            makeSnapshot("2026-12", 150000, "auto"),
          ],
        }),
    });
  });

  it("removes deleted current-month snapshot in cache without refetching GET", async () => {
    apiMock.delete.mockReturnValue({
      json: () => Promise.resolve({ ok: true }),
    });

    const { result } = renderHook(() => useNetWorthHistoryQuery(true), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.snapshots).toHaveLength(2);
    });
    expect(apiMock.get).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.deleteSnapshot("2026-12");
    });

    expect(apiMock.delete).toHaveBeenCalledWith(
      "stats/net-worth-history/2026-12",
    );
    expect(apiMock.get).toHaveBeenCalledTimes(1);
    expect(result.current.snapshots.map((s) => s.year_month)).toEqual([
      "2026-11",
    ]);
  });

  it("merges refresh and upsert responses into cache sorted ASC without refetching GET", async () => {
    apiMock.put.mockReturnValue({
      json: () =>
        Promise.resolve({
          snapshot: makeSnapshot("2026-09", 80000, "manual"),
        }),
    });
    apiMock.post.mockReturnValue({
      json: () =>
        Promise.resolve({
          current_month: "2026-12",
          snapshot: makeSnapshot("2026-12", 175000, "auto"),
        }),
    });

    const { result } = renderHook(() => useNetWorthHistoryQuery(true), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.snapshots).toHaveLength(2);
    });

    await act(async () => {
      await result.current.upsertSnapshot("2026-09", {
        tanks_twd: 80000,
        portfolio_twd: 0,
        shared_books_twd: 0,
        loans_twd: 0,
      });
    });

    expect(result.current.snapshots.map((s) => s.year_month)).toEqual([
      "2026-09",
      "2026-11",
      "2026-12",
    ]);

    await act(async () => {
      await result.current.refreshCurrentMonth();
    });

    expect(
      result.current.snapshots.find((s) => s.year_month === "2026-12")
        ?.tanks_twd,
    ).toBe(175000);
    expect(apiMock.get).toHaveBeenCalledTimes(1);
  });
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useYearStatsQuery } from "./useYearStatsQuery";

const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

function wrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

describe("useYearStatsQuery", () => {
  beforeEach(() => {
    get.mockReset();
  });

  it("maps year stats and clears loading", async () => {
    get.mockReturnValue(
      jsonChain({
        year: 2026,
        months: [
          {
            month: "2026-01",
            income_twd: 10,
            expense_twd: 2,
            net_twd: 8,
          },
        ],
      }),
    );
    const { result } = renderHook(
      () =>
        useYearStatsQuery(
          2026,
          "id",
          "synced",
          (d) => d.months[0]?.income_twd ?? 0,
          "fail",
          0,
        ),
      { wrapper: wrapper() },
    );
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
      expect(result.current.value).toBe(10);
    });
    expect(result.current.error).toBeNull();
    expect(String(get.mock.calls[0]?.[0] ?? "")).toContain(
      "stats/year?year=2026",
    );
  });

  it("keeps last-good value on error", async () => {
    get.mockReturnValueOnce(
      jsonChain({
        year: 2026,
        months: [
          { month: "2026-01", income_twd: 5, expense_twd: 0, net_twd: 5 },
        ],
      }),
    );
    const { result, rerender } = renderHook(
      ({ year }) =>
        useYearStatsQuery(
          year,
          "id",
          "synced",
          (d) => d.months[0]?.income_twd ?? 0,
          "無法載入",
          0,
        ),
      { wrapper: wrapper(), initialProps: { year: 2026 } },
    );
    await waitFor(() => expect(result.current.value).toBe(5));

    get.mockReturnValueOnce({
      json: vi.fn().mockRejectedValue(new Error("boom")),
    });
    rerender({ year: 2025 });
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
      expect(result.current.error).toBe("無法載入");
    });
    expect(result.current.value).toBe(5);
  });
});

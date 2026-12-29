import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePersonalGetQuery } from "./usePersonalGetQuery";

const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

function wrapQueryClient(client: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

function wrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return wrapQueryClient(client);
}

describe("usePersonalGetQuery", () => {
  beforeEach(() => {
    get.mockReset();
  });

  it("maps data and clears loading on cold start", async () => {
    get.mockReturnValue(jsonChain({ n: 7 }));
    const { result } = renderHook(
      () =>
        usePersonalGetQuery(
          ["personal", "test", 1],
          "stats/test",
          (d: { n: number }) => d.n,
          "fail",
          0,
        ),
      { wrapper: wrapper() },
    );
    expect(result.current.loading).toBe(true);
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
      expect(result.current.value).toBe(7);
    });
    expect(result.current.error).toBeNull();
    expect(String(get.mock.calls[0]?.[0] ?? "")).toBe("stats/test");
  });

  it("keeps last-good value on error after success", async () => {
    get.mockReturnValueOnce(jsonChain({ n: 5 }));
    const { result, rerender } = renderHook(
      ({ key, path }: { key: readonly unknown[]; path: string }) =>
        usePersonalGetQuery(
          key,
          path,
          (d: { n: number }) => d.n,
          "無法載入",
          0,
        ),
      {
        wrapper: wrapper(),
        initialProps: {
          key: ["personal", "test", 2026] as readonly unknown[],
          path: "stats/test?year=2026",
        },
      },
    );
    await waitFor(() => expect(result.current.value).toBe(5));

    get.mockReturnValueOnce({
      json: vi.fn().mockRejectedValue(new Error("boom")),
    });
    rerender({
      key: ["personal", "test", 2025],
      path: "stats/test?year=2025",
    });
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
      expect(result.current.error).toBe("無法載入");
    });
    expect(result.current.value).toBe(5);
  });

  it("keeps previous value visible while refetching a new key", async () => {
    get.mockReturnValueOnce(jsonChain({ n: 3 }));
    const { result, rerender } = renderHook(
      ({ key, path }: { key: readonly unknown[]; path: string }) =>
        usePersonalGetQuery(key, path, (d: { n: number }) => d.n, "fail", 0),
      {
        wrapper: wrapper(),
        initialProps: {
          key: ["personal", "test", "a"] as readonly unknown[],
          path: "stats/a",
        },
      },
    );
    await waitFor(() => expect(result.current.value).toBe(3));

    let resolveSecond!: (v: { n: number }) => void;
    get.mockReturnValueOnce({
      json: vi.fn(
        () =>
          new Promise<{ n: number }>((resolve) => {
            resolveSecond = resolve;
          }),
      ),
    });
    rerender({
      key: ["personal", "test", "b"],
      path: "stats/b",
    });
    await waitFor(() => expect(get.mock.calls.length).toBe(2));
    expect(result.current.value).toBe(3);
    resolveSecond({ n: 9 });
    await waitFor(() => expect(result.current.value).toBe(9));
  });

  it("shares raw cache across observers with different maps", async () => {
    get.mockReturnValue(
      jsonChain({
        year: 2026,
        months: [
          { month: "2026-01", income_twd: 50, expense_twd: 10, net_twd: 40 },
        ],
      }),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const Provider = wrapQueryClient(client);
    const key = ["personal", "stats", "year", 2026] as const;
    const { result: kpis } = renderHook(
      () =>
        usePersonalGetQuery(
          key,
          "stats/year?year=2026",
          (d: {
            months: Array<{ income_twd: number; expense_twd: number }>;
          }) => ({
            income: d.months[0]?.income_twd ?? 0,
            expense: d.months[0]?.expense_twd ?? 0,
          }),
          "fail",
          { income: 0, expense: 0 },
        ),
      { wrapper: Provider },
    );
    const { result: firstIncome } = renderHook(
      () =>
        usePersonalGetQuery(
          key,
          "stats/year?year=2026",
          (d: { months: Array<{ income_twd: number }> }) =>
            d.months[0]?.income_twd ?? 0,
          "fail",
          0,
        ),
      { wrapper: Provider },
    );
    await waitFor(() => {
      expect(kpis.current.value).toEqual({ income: 50, expense: 10 });
      expect(firstIncome.current.value).toBe(50);
    });
    expect(get.mock.calls.length).toBe(1);
  });
});

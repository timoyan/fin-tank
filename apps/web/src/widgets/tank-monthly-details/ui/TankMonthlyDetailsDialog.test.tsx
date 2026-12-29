import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FundingLocation } from "@/shared/model/finance/types";
import {
  currentMonthBounds,
  TankMonthlyDetailsDialog,
} from "./TankMonthlyDetailsDialog";

const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

vi.mock("@/shared/model/finance/scheduleTime", () => ({
  todayLocalYmd: () => "2026-08-14",
}));

vi.mock("@/shared/model/finance/store", () => ({
  useFinanceStore: (
    selector: (s: {
      fundingLocations: { id: string; name: string }[];
      transactions: unknown[];
    }) => unknown,
  ) =>
    selector({
      fundingLocations: [
        { id: "t1", name: "Test Bank" },
        { id: "t2", name: "Other" },
      ],
      transactions: [],
    }),
}));

function jsonChain<T>(data: T) {
  return { json: () => Promise.resolve(data) };
}

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

describe("currentMonthBounds", () => {
  it("returns August 2026 bounds for 2026-08-14", () => {
    expect(currentMonthBounds("2026-08-14")).toEqual({
      from: "2026-08-01",
      to: "2026-08-31",
      monthStr: "2026-08",
    });
  });
});

describe("TankMonthlyDetailsDialog", () => {
  beforeEach(() => {
    get.mockReset();
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p.startsWith("transactions")) return jsonChain({ items: [] });
      if (p === "funding") return jsonChain({ fundingLocations: [] });
      return jsonChain({});
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("loads empty list from API", async () => {
    const onClose = vi.fn();
    renderWithQuery(
      <TankMonthlyDetailsDialog
        tank={
          {
            id: "t1",
            name: "Test Bank",
            currency: "TWD",
          } as unknown as FundingLocation
        }
        onClose={onClose}
      />,
    );

    expect(screen.getByText("Test Bank 本月明細")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "載入中…" })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText("本月尚無交易紀錄")).toBeInTheDocument();
    });
    expect(get).toHaveBeenCalled();
    const txCall = get.mock.calls
      .map((c) => String(c[0] ?? ""))
      .find((p) => p.startsWith("transactions"));
    expect(txCall).toBeDefined();
    expect(txCall).toContain("funding_id=t1");
    expect(txCall).toContain("from=2026-08-01");
    expect(txCall).toContain("to=2026-08-31");
    expect(txCall).toContain("exclude_buy_sell=0");
  });

  it("shows transfer row from API", async () => {
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p.startsWith("transactions")) {
        return jsonChain({
          items: [
            {
              id: "tx1",
              date: "2026-08-10",
              amount: 500,
              currency: "TWD",
              category_id: null,
              category_name: null,
              source_funding_id: "t2",
              dest_funding_id: "t1",
              description: null,
              kind: "cash",
            },
          ],
        });
      }
      if (p === "funding") return jsonChain({ fundingLocations: [] });
      return jsonChain({});
    });
    renderWithQuery(
      <TankMonthlyDetailsDialog
        tank={
          {
            id: "t1",
            name: "Test Bank",
            currency: "TWD",
          } as unknown as FundingLocation
        }
        onClose={vi.fn()}
      />,
    );
    await waitFor(() => {
      expect(screen.getByText("自 Other 轉入")).toBeInTheDocument();
    });
    expect(screen.getByText("+NT$ 500")).toBeInTheDocument();
  });

  it("shows error without fabricating local rows", async () => {
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p === "funding") return jsonChain({ fundingLocations: [] });
      return {
        json: () => Promise.reject(new Error("network")),
      };
    });
    renderWithQuery(
      <TankMonthlyDetailsDialog
        tank={
          {
            id: "t1",
            name: "Test Bank",
            currency: "TWD",
          } as unknown as FundingLocation
        }
        onClose={vi.fn()}
      />,
    );
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("無法載入本月明細");
    });
  });

  it("calls onClose when close button is clicked", async () => {
    get.mockReturnValue(jsonChain({ items: [] }));
    const onClose = vi.fn();
    renderWithQuery(
      <TankMonthlyDetailsDialog
        tank={
          {
            id: "t1",
            name: "Test Bank",
            currency: "TWD",
          } as unknown as FundingLocation
        }
        onClose={onClose}
      />,
    );
    await waitFor(() => {
      expect(screen.getByText("本月尚無交易紀錄")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "關閉" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

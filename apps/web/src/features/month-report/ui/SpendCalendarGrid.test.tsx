import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SpendCalendarGrid from "@/features/month-report/ui/SpendCalendarGrid";

const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => ({
    syncStatus: "synced" as const,
    wsLive: false,
  }),
}));

afterEach(() => {
  cleanup();
});

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

describe("SpendCalendarGrid", () => {
  beforeEach(() => {
    get.mockReset();
  });

  it("loads rows from GET /api/stats/calendar", async () => {
    const user = userEvent.setup();
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    const month = `${y}-${pad2(m)}`;
    const date = `${month}-10`;

    get.mockReturnValue(
      jsonChain({
        month,
        items: [
          {
            id: "1",
            date,
            amount: -120,
            currency: "TWD",
            category_id: "food",
            category_name: "餐飲",
            dest_funding_id: null,
            description: "午餐",
            updated_at: 1,
          },
        ],
      }),
    );

    renderWithQuery(<SpendCalendarGrid reportYear={y} />);

    await waitFor(() => {
      expect(screen.getByText("餐飲")).toBeTruthy();
      expect(screen.getByText("午餐")).toBeTruthy();
    });
    expect(String(get.mock.calls[0]?.[0] ?? "")).toContain(
      `stats/calendar?month=${month}`,
    );

    get.mockReturnValue(
      jsonChain({
        month: m === 1 ? `${y - 1}-12` : `${y}-${pad2(m - 1)}`,
        items: [],
      }),
    );
    await user.click(screen.getByLabelText("上一月"));
    const prev = m === 1 ? { y: y - 1, m: 12 } : { y, m: m - 1 };
    await waitFor(() => {
      expect(
        screen.getByText(new RegExp(`${prev.y}年${prev.m}月`)),
      ).toBeTruthy();
    });
  });
});

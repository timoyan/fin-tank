import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NuqsAdapter } from "nuqs/adapters/react-router/v7";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/app/App";
import { resetSessionStoreLoaderForTests } from "@/app/useSessionBootstrap";
import { notifySessionExpired } from "@/shared/auth/sessionEvents";

const fetchMe = vi.fn();
const bindStoreToUser = vi.fn();

vi.mock("@/shared/auth/authApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/shared/auth/authApi")>();
  return {
    ...actual,
    fetchMe: (...args: unknown[]) => fetchMe(...args),
    logoutRequest: vi.fn(),
  };
});

vi.mock("@/shared/auth/sessionStore", () => ({
  bindStoreToUser: (...args: unknown[]) => bindStoreToUser(...args),
  resetFinanceStoreForLogout: vi.fn(),
}));

vi.mock("@/shared/auth/purgeLegacyLocalState", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/shared/auth/purgeLegacyLocalState")
    >();
  return {
    ...actual,
    purgeLegacyLocalState: vi.fn(),
  };
});

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: vi.fn(() => ({
      json: vi.fn().mockResolvedValue({ data: {}, timestamp: Date.now() }),
    })),
    post: vi.fn(() => ({
      json: vi.fn().mockResolvedValue({ timestamp: Date.now() }),
    })),
  },
}));

describe("App mobile auth gate (M1)", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    resetSessionStoreLoaderForTests();
    fetchMe.mockClear();
    bindStoreToUser.mockClear();
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 390,
    });
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: (query: string) => ({
        matches: query.includes("max-width: 767px"),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });
  });

  it("shows LoginPage when session is missing", async () => {
    fetchMe.mockResolvedValue(null);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/dashboard"]}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "登入" })).toBeInTheDocument();
    });
    expect(screen.queryByText("手機版開發中")).not.toBeInTheDocument();
  });

  it("shows DashboardPage on /dashboard when logged in (M3)", async () => {
    fetchMe.mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      nickname: "手機用戶",
      created_at: 1,
    });
    bindStoreToUser.mockResolvedValue(undefined);

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/dashboard"]}>
          <NuqsAdapter>
            <App />
          </NuqsAdapter>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(
      () => {
        expect(
          screen.getByRole("group", { name: "本月統計" }),
        ).toBeInTheDocument();
      },
      { timeout: 4000 },
    );
    expect(screen.getByRole("link", { name: "更多" })).toBeInTheDocument();
    expect(screen.queryByText("手機版開發中")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "記帳" })).toBeInTheDocument();
  });

  it("shows dismissible session-expired banner on login after 401 while logged in", async () => {
    fetchMe.mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      nickname: "手機用戶",
      created_at: 1,
    });
    bindStoreToUser.mockResolvedValue(undefined);

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/dashboard"]}>
          <NuqsAdapter>
            <App />
          </NuqsAdapter>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(
      () => {
        expect(
          screen.getByRole("group", { name: "本月統計" }),
        ).toBeInTheDocument();
      },
      { timeout: 4000 },
    );

    act(() => {
      notifySessionExpired();
    });

    await waitFor(
      () => {
        expect(
          screen.getByTestId("session-expired-banner"),
        ).toBeInTheDocument();
      },
      { timeout: 4000 },
    );
    expect(screen.getByRole("button", { name: "登入" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "關閉通知" }));
    expect(
      screen.queryByTestId("session-expired-banner"),
    ).not.toBeInTheDocument();
  });
});

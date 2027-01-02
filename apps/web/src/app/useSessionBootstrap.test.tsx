import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  resetSessionStoreLoaderForTests,
  SESSION_EXPIRED_NOTICE,
  useSessionBootstrap,
  VISIBILITY_REVALIDATE_INTERVAL_MS,
} from "@/app/useSessionBootstrap";
import {
  notifySessionExpired,
  onSessionLogout,
} from "@/shared/auth/sessionEvents";
import { applyTheme, THEME_STORAGE_KEY } from "@/shared/theme";

const fetchMe = vi.fn();
const bindStoreToUser = vi.fn();
const logoutRequest = vi.fn();
const resetFinanceStoreForLogout = vi.fn();
const apiGetJson = vi.fn();
const apiGet = vi.fn((..._args: unknown[]) => ({ json: apiGetJson }));

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => apiGet(...args),
  },
}));

vi.mock("@/shared/auth/authApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/shared/auth/authApi")>();
  return {
    ...actual,
    fetchMe: (...args: unknown[]) => fetchMe(...args),
    logoutRequest: (...args: unknown[]) => logoutRequest(...args),
  };
});

vi.mock("@/shared/auth/sessionStore", () => ({
  bindStoreToUser: (...args: unknown[]) => bindStoreToUser(...args),
  resetFinanceStoreForLogout: (...args: unknown[]) =>
    resetFinanceStoreForLogout(...args),
}));

function GateProbe() {
  const { authReady, user } = useSessionBootstrap();
  if (!authReady) return <div>載入中…</div>;
  if (!user) return <div>登入</div>;
  return <div>工作區</div>;
}

describe("useSessionBootstrap", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    resetSessionStoreLoaderForTests();
    fetchMe.mockClear();
    bindStoreToUser.mockClear();
    logoutRequest.mockClear();
    resetFinanceStoreForLogout.mockClear();
    apiGet.mockClear();
    apiGetJson.mockClear();
    bindStoreToUser.mockResolvedValue(undefined);
    logoutRequest.mockResolvedValue(undefined);
    apiGetJson.mockResolvedValue({
      user: { id: "u1", email: "a@b.com", nickname: "N" },
    });
  });

  it("does not show login before authReady", async () => {
    let resolveMe: (value: null) => void = () => {};
    fetchMe.mockImplementation(
      () =>
        new Promise<null>((resolve) => {
          resolveMe = resolve;
        }),
    );

    render(<GateProbe />);
    expect(screen.getByText("載入中…")).toBeInTheDocument();
    expect(screen.queryByText("登入")).not.toBeInTheDocument();

    await act(async () => {
      resolveMe(null);
    });
    expect(await screen.findByText("登入")).toBeInTheDocument();
  });

  it("leaves user null when fetchMe returns null", async () => {
    fetchMe.mockResolvedValue(null);
    const { result } = renderHook(() => useSessionBootstrap());

    await waitFor(() => {
      expect(result.current.authReady).toBe(true);
    });
    expect(result.current.user).toBeNull();
    expect(bindStoreToUser).not.toHaveBeenCalled();
  });

  it("binds store when fetchMe returns a user", async () => {
    fetchMe.mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      nickname: "N",
    });
    const { result } = renderHook(() => useSessionBootstrap());

    await waitFor(() => {
      expect(result.current.authReady).toBe(true);
    });
    expect(bindStoreToUser).toHaveBeenCalledWith("u1");
    expect(result.current.user).toEqual({
      id: "u1",
      email: "a@b.com",
      nickname: "N",
    });
  });

  it("hydrates server theme preference on boot and visibility revalidation", async () => {
    window.localStorage.clear();
    applyTheme("water-drop", { persistLocal: false });

    let now = 1_000_000;
    const nowSpy = vi.spyOn(Date, "now").mockImplementation(() => now);
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });

    try {
      fetchMe.mockResolvedValue({
        id: "u1",
        email: "a@b.com",
        nickname: "N",
        theme: "deep-reservoir",
      });

      const { result } = renderHook(() => useSessionBootstrap());
      await waitFor(() => expect(result.current.user?.id).toBe("u1"));

      expect(document.documentElement.dataset.theme).toBe("deep-reservoir");
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe(
        "deep-reservoir",
      );

      apiGetJson.mockResolvedValueOnce({
        user: {
          id: "u1",
          email: "a@b.com",
          nickname: "N",
          theme: "warm-paper",
        },
      });
      now += VISIBILITY_REVALIDATE_INTERVAL_MS + 1_000;
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(document.documentElement.dataset.theme).toBe("warm-paper");
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("warm-paper");
    } finally {
      nowSpy.mockRestore();
    }
  });

  it("hydrates theme on onAuthenticated (direct and fetchMe fallback) and refreshUser", async () => {
    window.localStorage.clear();
    applyTheme("water-drop", { persistLocal: false });

    fetchMe.mockResolvedValue(null);
    const { result } = renderHook(() => useSessionBootstrap());
    await waitFor(() => expect(result.current.authReady).toBe(true));

    // Direct theme on AuthUser from login/register response
    await act(async () => {
      await result.current.onAuthenticated({
        id: "u1",
        email: "a@b.com",
        nickname: "N",
        theme: "deep-reservoir",
      });
    });
    expect(document.documentElement.dataset.theme).toBe("deep-reservoir");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe(
      "deep-reservoir",
    );

    // Fallback fetchMe when AuthUser omits theme
    fetchMe.mockResolvedValueOnce({
      id: "u1",
      email: "a@b.com",
      nickname: "N",
      theme: "warm-paper",
    });
    await act(async () => {
      await result.current.onAuthenticated({
        id: "u1",
        email: "a@b.com",
        nickname: "N",
      });
    });
    expect(document.documentElement.dataset.theme).toBe("warm-paper");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("warm-paper");

    // refreshUser hydrates updated remote theme
    fetchMe.mockResolvedValueOnce({
      id: "u1",
      email: "a@b.com",
      nickname: "N",
      theme: "water-drop",
    });
    await act(async () => {
      await result.current.refreshUser();
    });
    expect(document.documentElement.dataset.theme).toBe("water-drop");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("water-drop");
  });

  it("clears store, queryClient, and sets notice once on concurrent 401 while logged in", async () => {
    fetchMe.mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      nickname: "N",
    });
    const client = new QueryClient();
    const clearSpy = vi.spyOn(client, "clear");
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useSessionBootstrap(), { wrapper });
    await waitFor(() => expect(result.current.user?.id).toBe("u1"));

    act(() => {
      notifySessionExpired();
      notifySessionExpired();
    });

    expect(result.current.user).toBeNull();
    expect(result.current.sessionNotice).toBe(SESSION_EXPIRED_NOTICE);
    expect(resetFinanceStoreForLogout).toHaveBeenCalledTimes(1);
    expect(resetFinanceStoreForLogout).toHaveBeenCalledWith("u1");
    expect(clearSpy).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.dismissSessionNotice();
    });
    expect(result.current.sessionNotice).toBeNull();
  });

  it("does NOT set sessionNotice when 401 fires while logged out", async () => {
    fetchMe.mockResolvedValue(null);
    const { result } = renderHook(() => useSessionBootstrap());
    await waitFor(() => expect(result.current.authReady).toBe(true));

    act(() => {
      notifySessionExpired();
    });

    expect(result.current.user).toBeNull();
    expect(result.current.sessionNotice).toBeNull();
    expect(resetFinanceStoreForLogout).not.toHaveBeenCalled();
  });

  it("clears notice on manual logout and clears queryClient", async () => {
    fetchMe.mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      nickname: "N",
    });
    const client = new QueryClient();
    const clearSpy = vi.spyOn(client, "clear");
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useSessionBootstrap(), { wrapper });
    await waitFor(() => expect(result.current.user?.id).toBe("u1"));

    const off = onSessionLogout(() => {});
    await act(async () => {
      await result.current.logout();
    });
    off();

    expect(logoutRequest).toHaveBeenCalledTimes(1);
    expect(resetFinanceStoreForLogout).toHaveBeenCalledWith("u1");
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(result.current.user).toBeNull();
    expect(result.current.sessionNotice).toBeNull();
  });

  it("throttles visibilitychange auth/me checks and keeps user on transient error", async () => {
    let now = 1_000_000;
    const nowSpy = vi.spyOn(Date, "now").mockImplementation(() => now);
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });

    try {
      fetchMe.mockResolvedValue({
        id: "u1",
        email: "a@b.com",
        nickname: "N",
      });
      const { result } = renderHook(() => useSessionBootstrap());
      await waitFor(() => expect(result.current.user?.id).toBe("u1"));

      // Within throttle window: should NOT call auth/me
      now += VISIBILITY_REVALIDATE_INTERVAL_MS - 1_000;
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(apiGet).not.toHaveBeenCalled();

      // Past throttle window with transient network error: calls auth/me and keeps user
      apiGetJson.mockRejectedValueOnce(new TypeError("Failed to fetch"));
      now += 2_000;
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
        await Promise.resolve();
      });
      expect(apiGet).toHaveBeenCalledTimes(1);
      expect(apiGet).toHaveBeenCalledWith("auth/me");
      expect(result.current.user?.id).toBe("u1");
      expect(result.current.sessionNotice).toBeNull();
    } finally {
      nowSpy.mockRestore();
    }
  });

  it("signs out without notice on cross-tab logout broadcast", async () => {
    const originalBroadcastChannel = globalThis.BroadcastChannel;
    const instances: FakeBroadcastChannel[] = [];
    class FakeBroadcastChannel {
      name: string;
      onmessage: ((event: MessageEvent) => void) | null = null;
      postMessage = vi.fn((data: unknown) => {
        for (const other of instances) {
          if (other !== this && other.name === this.name && other.onmessage) {
            other.onmessage({ data } as MessageEvent);
          }
        }
      });
      close = vi.fn();
      constructor(name: string) {
        this.name = name;
        instances.push(this);
      }
    }
    globalThis.BroadcastChannel =
      FakeBroadcastChannel as unknown as typeof BroadcastChannel;

    try {
      fetchMe.mockResolvedValue({
        id: "u1",
        email: "a@b.com",
        nickname: "N",
      });
      const client = new QueryClient();
      const clearSpy = vi.spyOn(client, "clear");
      const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      );

      const { result } = renderHook(() => useSessionBootstrap(), { wrapper });
      await waitFor(() => expect(result.current.user?.id).toBe("u1"));

      const sibling = new FakeBroadcastChannel("fin-tank-auth");
      act(() => {
        sibling.postMessage({ type: "logout" });
      });

      expect(result.current.user).toBeNull();
      expect(result.current.sessionNotice).toBeNull();
      expect(resetFinanceStoreForLogout).toHaveBeenCalledTimes(1);
      expect(resetFinanceStoreForLogout).toHaveBeenCalledWith("u1");
      expect(clearSpy).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.BroadcastChannel = originalBroadcastChannel;
    }
  });

  it("logout still clears user when sessionStore dynamic import rejects", async () => {
    fetchMe.mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      nickname: "N",
    });
    const client = new QueryClient();
    const clearSpy = vi.spyOn(client, "clear");
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useSessionBootstrap(), { wrapper });
    await waitFor(() => expect(result.current.user?.id).toBe("u1"));

    resetSessionStoreLoaderForTests();
    vi.doMock("@/shared/auth/sessionStore", () =>
      Promise.reject(new Error("chunk failed")),
    );

    await act(async () => {
      await result.current.logout();
    });

    expect(result.current.user).toBeNull();
    expect(logoutRequest).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);

    vi.doUnmock("@/shared/auth/sessionStore");
    resetSessionStoreLoaderForTests();
  });
});

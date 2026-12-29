import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Outlet } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/app/App";
import { useApp } from "@/shared/model/appContext";
import { useFinanceStore } from "@/shared/model/finance/store";

let desktopRenderCount = 0;
let mobileRenderCount = 0;

function DesktopProbe() {
  const { isMobile, syncStatus } = useApp();
  desktopRenderCount += 1;
  return (
    <div data-testid="desktop-shell">
      desktop:{String(isMobile)}:{syncStatus}
      <Outlet />
    </div>
  );
}

function MobileProbe() {
  const { isMobile, syncStatus } = useApp();
  mobileRenderCount += 1;
  return (
    <div data-testid="mobile-shell">
      mobile:{String(isMobile)}:{syncStatus}
      <Outlet />
    </div>
  );
}

vi.mock("@/widgets/authenticated-shell", () => ({
  default: DesktopProbe,
}));

vi.mock("@/widgets/mobile-shell", () => ({
  default: MobileProbe,
}));

vi.mock("@/pages/dashboard", () => ({
  default: () => <div data-testid="dashboard-page">dashboard</div>,
}));

const testUser = { id: "u1", email: "a@b.com", nickname: "測試" };
const syncRhythmResult = {
  isOnline: true,
  wsLive: false,
  syncStatus: "synced" as const,
  triggerSync: vi.fn(),
};

vi.mock("@/app/useSessionBootstrap", () => ({
  useSessionBootstrap: () => ({
    user: testUser,
    authReady: true,
    bootError: null,
    sessionNotice: null,
    dismissSessionNotice: vi.fn(),
    onAuthenticated: vi.fn(),
    refreshUser: vi.fn(),
    logout: vi.fn(async () => {}),
  }),
}));

vi.mock("@/app/useClientSyncRhythm", () => ({
  useClientSyncRhythm: () => syncRhythmResult,
}));

vi.mock("@/app/useEmailChangeConfirmOnLoad", () => ({
  useEmailChangeConfirmOnLoad: () => ({
    emailChangeBanner: null,
    dismissEmailChangeBanner: vi.fn(),
  }),
}));

vi.mock("@/app/useInviteAcceptOnLoad", () => ({
  useInviteAcceptOnLoad: () => {},
}));

vi.mock("@/app/useOAuthAuthorizeReturn", () => ({
  useOAuthAuthorizeReturn: () => ({ handleAuthenticated: vi.fn() }),
}));

vi.mock("@/app/useUrlPageUiSync", () => ({
  useUrlPageUiSync: () => {},
}));

vi.mock("@/app/WorkspaceDocumentTitle", () => ({
  WorkspaceDocumentTitle: () => null,
}));

vi.mock("@/shared/lib/useEnsurePersonalCategoryCatalog", () => ({
  useEnsurePersonalCategoryCatalog: () => {},
}));

vi.mock("@/shared/lib/useEnsurePersonalFundingCatalog", () => ({
  useEnsurePersonalFundingCatalog: () => {},
}));

vi.mock("@/shared/lib/useFinanceQueryPersist", () => ({
  useFinanceQueryPersist: () => {},
}));

type MediaListener = (e: MediaQueryListEvent) => void;

function createMockMatchMedia(initialMobile: boolean) {
  let mobileMatches = initialMobile;
  const mobileListeners = new Set<MediaListener>();
  const touchListeners = new Set<MediaListener>();

  const mock = vi.fn().mockImplementation((query: string) => {
    const isMobileQuery = query === "(max-width: 767px)";
    const listeners = isMobileQuery ? mobileListeners : touchListeners;
    return {
      get matches() {
        return isMobileQuery ? mobileMatches : false;
      },
      media: query,
      onchange: null,
      addEventListener: (_event: string, listener: MediaListener) => {
        listeners.add(listener);
      },
      removeEventListener: (_event: string, listener: MediaListener) => {
        listeners.delete(listener);
      },
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => true,
    };
  });

  return {
    mock,
    setMobile(next: boolean) {
      mobileMatches = next;
      const event = {
        matches: next,
        media: "(max-width: 767px)",
      } as MediaQueryListEvent;
      for (const listener of mobileListeners) {
        listener(event);
      }
    },
  };
}

describe("App shell performance & breakpoint handling", () => {
  const originalMatchMedia = window.matchMedia;
  const originalInnerWidth = window.innerWidth;
  let initialRates: ReturnType<typeof useFinanceStore.getState>["rates"];
  let initialLastSyncTime: number;

  beforeEach(() => {
    desktopRenderCount = 0;
    mobileRenderCount = 0;
    const s = useFinanceStore.getState();
    initialRates = s.rates;
    initialLastSyncTime = s.last_sync_time;
  });

  afterEach(() => {
    cleanup();
    useFinanceStore.setState({
      rates: initialRates,
      last_sync_time: initialLastSyncTime,
    });
    window.matchMedia = originalMatchMedia;
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: originalInnerWidth,
    });
  });

  it("does not re-render useApp() consumers when unrelated useFinanceStore slices mutate", async () => {
    const mq = createMockMatchMedia(false);
    window.matchMedia = mq.mock as unknown as typeof window.matchMedia;

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByTestId("desktop-shell")).toHaveTextContent(
      "desktop:false:synced",
    );
    const rendersBeforeMutation = desktopRenderCount;

    act(() => {
      useFinanceStore.setState((prev) => ({
        ...prev,
        rates: { rates: { TWD: 1, USD: 32.5 }, updated_at: Date.now() },
        last_sync_time: Date.now(),
      }));
    });

    expect(desktopRenderCount).toBe(rendersBeforeMutation);
  });

  it("switches shells on matchMedia change events and ignores non-crossing window resize events", async () => {
    const mq = createMockMatchMedia(false);
    window.matchMedia = mq.mock as unknown as typeof window.matchMedia;

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByTestId("desktop-shell")).toBeInTheDocument();
    const rendersBeforeResize = desktopRenderCount;

    // Non-crossing resize event should be ignored
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 1024,
    });
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(desktopRenderCount).toBe(rendersBeforeResize);
    expect(screen.getByTestId("desktop-shell")).toBeInTheDocument();

    // Crossing the breakpoint via matchMedia switches to MobileLayout
    act(() => {
      mq.setMobile(true);
    });
    expect(await screen.findByTestId("mobile-shell")).toHaveTextContent(
      "mobile:true:synced",
    );
    expect(mobileRenderCount).toBeGreaterThan(0);
  });
});

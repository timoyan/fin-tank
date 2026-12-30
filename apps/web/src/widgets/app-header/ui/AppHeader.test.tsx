import {
  act,
  cleanup,
  render as rtlRender,
  screen,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react-router/v7";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOCALE_STORAGE_KEY, setLocale } from "@/shared/i18n";
import { setNeedRefresh, setUpdateSwFn } from "@/shared/lib/pwa/pwaUpdate";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";
import { createQueryClientWrapper } from "@/test/withQueryClient";
import { RAIL_AUTO_COLLAPSE_QUERY } from "@/widgets/app-header/model/useCollapsibleRail";
import AppHeader from "@/widgets/app-header/ui/AppHeader";

function mockMatchMedia(initialMatches: boolean) {
  let matches = initialMatches;
  const listeners = new Set<(e: MediaQueryListEvent) => void>();
  const mql = {
    get matches() {
      return matches;
    },
    media: RAIL_AUTO_COLLAPSE_QUERY,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(
      (type: string, cb: (e: MediaQueryListEvent) => void) => {
        if (type === "change") listeners.add(cb);
      },
    ),
    removeEventListener: vi.fn(
      (type: string, cb: (e: MediaQueryListEvent) => void) => {
        if (type === "change") listeners.delete(cb);
      },
    ),
    dispatchEvent: vi.fn(),
  } as unknown as MediaQueryList;

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn(() => mql),
  });

  return {
    emitChange(nextMatches: boolean) {
      matches = nextMatches;
      const event = {
        matches: nextMatches,
        media: RAIL_AUTO_COLLAPSE_QUERY,
      } as MediaQueryListEvent;
      for (const listener of listeners) {
        listener(event);
      }
    },
  };
}

/** Settings panels behind the header run catalog queries; keep them disabled. */
const render = (ui: ReactElement) =>
  rtlRender(ui, { wrapper: createQueryClientWrapper() });

let mockSyncStatus: "synced" | "syncing" | "offline" = "synced";

vi.mock("@/shared/model/appContext", () => ({
  useOptionalAppUser: () => null,
  useCatalogSessionEnabled: () => false,
  useApp: () => ({
    user: {
      id: "u1",
      email: "a@b.com",
      nickname: "測試用戶",
      created_at: 1,
    },
    logout: vi.fn(),
    isTouch: false,
    isMobile: false,
    isOnline: true,
    wsLive: false,
    syncStatus: mockSyncStatus,
    triggerSync: vi.fn(),
  }),
}));

describe("AppHeader PWA update prompt", () => {
  beforeEach(() => {
    setNeedRefresh(false);
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      rates: { rates: { USD: 32 }, updated_at: 1 },
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("desktop rail nests 帳本／投資 under 共享", () => {
    render(
      <MemoryRouter initialEntries={["/share"]}>
        <NuqsAdapter>
          <AppHeader />
        </NuqsAdapter>
      </MemoryRouter>,
    );

    const nav = screen.getByRole("navigation", { name: "工作區" });
    expect(nav).toHaveTextContent("共享");
    expect(screen.getByRole("link", { name: "帳本" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "投資" })).toHaveAttribute(
      "href",
      "/share?shareTab=portfolio",
    );
    expect(screen.queryByRole("link", { name: "共享" })).toBeNull();
  });

  it("marks 投資 current when shareTab=portfolio", () => {
    render(
      <MemoryRouter initialEntries={["/share?shareTab=portfolio"]}>
        <NuqsAdapter>
          <AppHeader />
        </NuqsAdapter>
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "投資" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "帳本" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("does not render update prompt button when needRefresh is false", () => {
    render(
      <MemoryRouter>
        <NuqsAdapter>
          <AppHeader />
        </NuqsAdapter>
      </MemoryRouter>,
    );

    expect(screen.getByText("Fin Tank")).toBeDefined();
    expect(screen.queryByText("點擊更新")).toBeNull();
  });

  it("renders update prompt button when needRefresh is true and triggers update on click", async () => {
    const user = userEvent.setup();
    const updateFn = vi.fn().mockResolvedValue(undefined);
    setUpdateSwFn(updateFn);
    setNeedRefresh(true);

    render(
      <MemoryRouter>
        <NuqsAdapter>
          <AppHeader />
        </NuqsAdapter>
      </MemoryRouter>,
    );

    expect(screen.getByText("Fin Tank")).toBeDefined();
    const updateBtn = screen.getByRole("button", {
      name: "點擊更新",
    });
    expect(updateBtn).toBeDefined();

    await user.click(updateBtn);
    expect(updateFn).toHaveBeenCalledWith(true);
  });

  it("lazily mounts ExchangeRateDrawer when clicking 匯率表", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <NuqsAdapter>
          <AppHeader />
        </NuqsAdapter>
      </MemoryRouter>,
    );

    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(screen.getByRole("button", { name: "匯率表" }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("💱 匯率表");
  });

  it("lazily mounts ExchangeRateDrawer from ?drawer=rates and unmounts on close", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/?drawer=rates"]}>
        <NuqsAdapter>
          <AppHeader />
        </NuqsAdapter>
      </MemoryRouter>,
    );

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("💱 匯率表");

    await user.click(screen.getByRole("button", { name: "關閉" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("AppHeader collapsible rail", () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    mockSyncStatus = "synced";
    setNeedRefresh(false);
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      rates: { rates: { USD: 32 }, updated_at: 1 },
    });
  });

  afterEach(() => {
    cleanup();
    window.localStorage.removeItem(LOCALE_STORAGE_KEY);
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
    vi.restoreAllMocks();
  });

  it("toggles between expanded (220px) and collapsed (64px) manually", async () => {
    mockMatchMedia(false);
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <NuqsAdapter>
          <AppHeader onOpenCommandPalette={vi.fn()} />
        </NuqsAdapter>
      </MemoryRouter>,
    );

    const rail = screen.getByRole("banner");
    expect(rail).toHaveAttribute("data-collapsed", "false");
    expect(rail).toHaveStyle({ width: "220px" });
    expect(screen.getByText("Fin Tank")).toBeDefined();
    expect(screen.getByText("a@b.com")).toBeDefined();

    const collapseBtn = screen.getByRole("button", { name: "收合側欄" });
    expect(collapseBtn).toHaveAttribute("aria-expanded", "true");
    await user.click(collapseBtn);

    expect(rail).toHaveAttribute("data-collapsed", "true");
    expect(rail).toHaveStyle({ width: "64px" });
    expect(screen.queryByText("Fin Tank")).toBeNull();
    expect(screen.queryByText("a@b.com")).toBeNull();
    expect(screen.queryByText("共享")).toBeNull();

    // Accessible names & tooltips stay intact
    expect(screen.getByRole("button", { name: "快速搜尋" })).toBeDefined();
    expect(screen.getByRole("link", { name: "設定" })).toHaveAttribute(
      "title",
      "設定",
    );
    expect(screen.getByRole("link", { name: "總覽" })).toHaveAttribute(
      "title",
      "總覽",
    );
    expect(screen.getByRole("button", { name: "匯率表" })).toHaveAttribute(
      "title",
      "匯率表",
    );
    expect(screen.getByRole("button", { name: "登出" })).toHaveAttribute(
      "title",
      "登出",
    );
    expect(
      screen.getByRole("img", { name: "測試用戶 (a@b.com)" }),
    ).toHaveTextContent("測");

    const expandBtn = screen.getByRole("button", { name: "展開側欄" });
    expect(expandBtn).toHaveAttribute("aria-expanded", "false");
    await user.click(expandBtn);

    expect(rail).toHaveAttribute("data-collapsed", "false");
    expect(rail).toHaveStyle({ width: "220px" });
    expect(screen.getByText("Fin Tank")).toBeDefined();
    expect(screen.getByText("a@b.com")).toBeDefined();
  });

  it("auto-collapses when viewport shrinks below 1024px and auto-expands at >= 1024px", () => {
    const mm = mockMatchMedia(false);
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <NuqsAdapter>
          <AppHeader />
        </NuqsAdapter>
      </MemoryRouter>,
    );

    const rail = screen.getByRole("banner");
    expect(rail).toHaveAttribute("data-collapsed", "false");

    act(() => {
      mm.emitChange(true);
    });
    expect(rail).toHaveAttribute("data-collapsed", "true");
    expect(rail).toHaveStyle({ width: "64px" });

    act(() => {
      mm.emitChange(false);
    });
    expect(rail).toHaveAttribute("data-collapsed", "false");
    expect(rail).toHaveStyle({ width: "220px" });
  });

  it("preserves active route, PWA update, command palette, sync label, and rates drawer when collapsed", async () => {
    mockMatchMedia(true);
    const user = userEvent.setup();
    const onOpenCommandPalette = vi.fn();
    const updateFn = vi.fn().mockResolvedValue(undefined);
    setUpdateSwFn(updateFn);
    setNeedRefresh(true);

    render(
      <MemoryRouter initialEntries={["/share?shareTab=portfolio"]}>
        <NuqsAdapter>
          <AppHeader onOpenCommandPalette={onOpenCommandPalette} />
        </NuqsAdapter>
      </MemoryRouter>,
    );

    expect(screen.getByRole("banner")).toHaveAttribute(
      "data-collapsed",
      "true",
    );

    // Active nested share route
    expect(screen.getByRole("link", { name: "投資" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "投資" })).toHaveAttribute(
      "title",
      "共享 · 投資",
    );
    expect(screen.getByRole("link", { name: "帳本" })).not.toHaveAttribute(
      "aria-current",
    );

    // PWA update button
    const updateBtn = screen.getByRole("button", { name: "點擊更新" });
    await user.click(updateBtn);
    expect(updateFn).toHaveBeenCalledWith(true);

    // Quick search
    await user.click(screen.getByRole("button", { name: "快速搜尋" }));
    expect(onOpenCommandPalette).toHaveBeenCalledTimes(1);

    // Sync button keeps accessible name and title
    const syncBtn = screen
      .getAllByRole("button")
      .find((btn) => btn.getAttribute("title")?.includes("同步"));
    expect(syncBtn).toBeDefined();
    expect(syncBtn?.getAttribute("aria-label")).toBeTruthy();

    // Exchange rates drawer opens
    await user.click(screen.getByRole("button", { name: "匯率表" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("💱 匯率表");
  });

  it("renders aria-label 同步中… and spinner SVG when syncing while collapsed", () => {
    mockSyncStatus = "syncing";
    mockMatchMedia(true);

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <NuqsAdapter>
          <AppHeader />
        </NuqsAdapter>
      </MemoryRouter>,
    );

    const syncBtn = screen.getByRole("button", { name: "同步中…" });
    expect(syncBtn).toBeDisabled();
    expect(syncBtn).toHaveAttribute("aria-busy", "true");
    expect(syncBtn.querySelector("svg.ft-spin")).not.toBeNull();
  });

  it("renders English navigation labels when locale is en", async () => {
    mockSyncStatus = "synced";
    mockMatchMedia(false);
    await setLocale("en");

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <NuqsAdapter>
          <AppHeader onOpenCommandPalette={vi.fn()} />
        </NuqsAdapter>
      </MemoryRouter>,
    );

    expect(screen.getByRole("navigation", { name: "Workspace" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Dashboard" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Personal" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Settings" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeDefined();
  });

  it("switches locale via rail-language-switcher dropdown in the desktop footer", async () => {
    mockSyncStatus = "synced";
    mockMatchMedia(false);
    await setLocale("zh-TW");
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <NuqsAdapter>
          <AppHeader onOpenCommandPalette={vi.fn()} />
        </NuqsAdapter>
      </MemoryRouter>,
    );

    const switcher = screen.getByTestId("rail-language-switcher");
    expect(switcher).toHaveTextContent("繁體中文");
    expect(screen.getByRole("link", { name: "總覽" })).toBeDefined();

    await user.click(switcher);
    await user.click(screen.getByRole("option", { name: "日本語" }));

    expect(
      await screen.findByRole("link", { name: "ダッシュボード" }),
    ).toBeDefined();
    expect(switcher).toHaveTextContent("日本語");

    await user.click(switcher);
    await user.click(screen.getByRole("option", { name: "한국어" }));

    expect(await screen.findByRole("link", { name: "대시보드" })).toBeDefined();
    expect(switcher).toHaveTextContent("한국어");

    await user.click(switcher);
    await user.click(screen.getByRole("option", { name: "English" }));

    expect(
      await screen.findByRole("link", { name: "Dashboard" }),
    ).toBeDefined();
    expect(switcher).toHaveTextContent("English");

    await user.click(switcher);
    await user.click(screen.getByRole("option", { name: "繁體中文" }));

    expect(await screen.findByRole("link", { name: "總覽" })).toBeDefined();
    expect(switcher).toHaveTextContent("繁體中文");
  });

  it("opens rail-language-switcher dropdown when collapsed", async () => {
    mockSyncStatus = "synced";
    mockMatchMedia(true);
    await setLocale("zh-TW");
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <NuqsAdapter>
          <AppHeader onOpenCommandPalette={vi.fn()} />
        </NuqsAdapter>
      </MemoryRouter>,
    );

    const switcher = screen.getByTestId("rail-language-switcher");
    expect(switcher).toHaveAttribute("aria-label", "語言");
    expect(switcher).toHaveAttribute("title", "語言");

    await user.click(switcher);
    await user.click(screen.getByRole("option", { name: "English" }));

    expect(
      await screen.findByRole("link", { name: "Dashboard" }),
    ).toBeDefined();
    expect(switcher).toHaveAttribute("aria-label", "Language");
  });
});

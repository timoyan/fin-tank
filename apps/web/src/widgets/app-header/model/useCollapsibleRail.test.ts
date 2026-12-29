import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  RAIL_AUTO_COLLAPSE_QUERY,
  useCollapsibleRail,
} from "@/widgets/app-header/model/useCollapsibleRail";

function mockMatchMedia(initialMatches: boolean) {
  let matches = initialMatches;
  const listeners = new Set<(e: MediaQueryListEvent) => void>();
  const addEventListener = vi.fn(
    (type: string, cb: (e: MediaQueryListEvent) => void) => {
      if (type === "change") listeners.add(cb);
    },
  );
  const removeEventListener = vi.fn(
    (type: string, cb: (e: MediaQueryListEvent) => void) => {
      if (type === "change") listeners.delete(cb);
    },
  );

  const mql = {
    get matches() {
      return matches;
    },
    media: RAIL_AUTO_COLLAPSE_QUERY,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener,
    removeEventListener,
    dispatchEvent: vi.fn(),
  } as unknown as MediaQueryList;

  const matchMediaMock = vi.fn((query: string) => {
    expect(query).toBe(RAIL_AUTO_COLLAPSE_QUERY);
    return mql;
  });

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: matchMediaMock,
  });

  const emitChange = (nextMatches: boolean) => {
    matches = nextMatches;
    const event = {
      matches: nextMatches,
      media: RAIL_AUTO_COLLAPSE_QUERY,
    } as MediaQueryListEvent;
    for (const listener of listeners) {
      listener(event);
    }
  };

  return { addEventListener, removeEventListener, emitChange, matchMediaMock };
}

describe("useCollapsibleRail", () => {
  const originalMatchMedia = window.matchMedia;
  const originalInnerWidth = window.innerWidth;

  afterEach(() => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: originalInnerWidth,
    });
    vi.restoreAllMocks();
  });

  it("initializes expanded on wide viewport (matches: false)", () => {
    mockMatchMedia(false);
    const { result } = renderHook(() => useCollapsibleRail());
    expect(result.current.collapsed).toBe(false);
  });

  it("initializes collapsed on compact viewport (matches: true)", () => {
    mockMatchMedia(true);
    const { result } = renderHook(() => useCollapsibleRail());
    expect(result.current.collapsed).toBe(true);
  });

  it("auto-collapses on crossing below 1024px and auto-expands on crossing >= 1024px", () => {
    const mm = mockMatchMedia(false);
    const { result } = renderHook(() => useCollapsibleRail());

    expect(result.current.collapsed).toBe(false);

    act(() => {
      mm.emitChange(true);
    });
    expect(result.current.collapsed).toBe(true);

    act(() => {
      mm.emitChange(false);
    });
    expect(result.current.collapsed).toBe(false);
  });

  it("preserves manual toggle until next threshold crossing", () => {
    const mm = mockMatchMedia(false);
    const { result } = renderHook(() => useCollapsibleRail());

    act(() => {
      result.current.toggle();
    });
    expect(result.current.collapsed).toBe(true);

    act(() => {
      mm.emitChange(true);
    });
    expect(result.current.collapsed).toBe(true);

    act(() => {
      mm.emitChange(false);
    });
    expect(result.current.collapsed).toBe(false);
  });

  it("removes change listener on unmount", () => {
    const mm = mockMatchMedia(false);
    const { unmount } = renderHook(() => useCollapsibleRail());

    expect(mm.addEventListener).toHaveBeenCalledTimes(1);
    unmount();
    expect(mm.removeEventListener).toHaveBeenCalledTimes(1);
  });

  it("falls back to window.innerWidth resize crossing when matchMedia is unavailable", () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 1400,
    });

    const { result } = renderHook(() => useCollapsibleRail());
    expect(result.current.collapsed).toBe(false);

    // Manual toggle at wide viewport
    act(() => {
      result.current.toggle();
    });
    expect(result.current.collapsed).toBe(true);

    // Same-side resize (1400 -> 1200) preserves manual collapsed state
    act(() => {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: 1200,
      });
      window.dispatchEvent(new Event("resize"));
    });
    expect(result.current.collapsed).toBe(true);

    // Crossing below 1024px auto-collapses (already true, updates prevCompactRef)
    act(() => {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: 900,
      });
      window.dispatchEvent(new Event("resize"));
    });
    expect(result.current.collapsed).toBe(true);

    // Crossing back to >= 1024px auto-expands
    act(() => {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: 1280,
      });
      window.dispatchEvent(new Event("resize"));
    });
    expect(result.current.collapsed).toBe(false);
  });
});

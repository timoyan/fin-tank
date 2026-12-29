import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSyncWhileVisible } from "@/shared/sync/syncWhileVisible";

describe("useSyncWhileVisible", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => true,
    });
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("debounces focus into onFocusSync after 1s when online", () => {
    const onFocusSync = vi.fn();
    const onPoll = vi.fn();
    renderHook(() =>
      useSyncWhileVisible({
        onFocusSync,
        shouldPoll: () => true,
        onPoll,
      }),
    );

    act(() => {
      window.dispatchEvent(new Event("focus"));
      window.dispatchEvent(new Event("focus"));
    });
    expect(onFocusSync).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onFocusSync).toHaveBeenCalledTimes(1);
    expect(onPoll).not.toHaveBeenCalled();
  });

  it("polls every 20s while visible, online, and shouldPoll", () => {
    const onFocusSync = vi.fn();
    const onPoll = vi.fn();
    renderHook(() =>
      useSyncWhileVisible({
        onFocusSync,
        shouldPoll: () => true,
        onPoll,
      }),
    );

    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(onPoll).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(onPoll).toHaveBeenCalledTimes(2);
  });

  it("skips poll ticks when shouldPoll is false", () => {
    const onPoll = vi.fn();
    renderHook(() =>
      useSyncWhileVisible({
        onFocusSync: vi.fn(),
        shouldPoll: () => false,
        onPoll,
      }),
    );

    act(() => {
      vi.advanceTimersByTime(40_000);
    });
    expect(onPoll).not.toHaveBeenCalled();
  });

  it("does not schedule focus sync when offline", () => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => false,
    });
    const onFocusSync = vi.fn();
    renderHook(() =>
      useSyncWhileVisible({
        onFocusSync,
        shouldPoll: () => true,
        onPoll: vi.fn(),
      }),
    );

    act(() => {
      window.dispatchEvent(new Event("focus"));
      vi.advanceTimersByTime(1000);
    });
    expect(onFocusSync).not.toHaveBeenCalled();
  });
});

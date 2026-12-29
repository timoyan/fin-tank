import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bindSyncOnWrite,
  pauseSyncOnWrite,
  requestSyncOnWrite,
} from "@/shared/sync/syncOnWrite";

describe("syncOnWrite", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    bindSyncOnWrite(null);
    pauseSyncOnWrite(false);
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => true,
    });
  });

  afterEach(() => {
    bindSyncOnWrite(null);
    pauseSyncOnWrite(false);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("is a no-op when unbound", () => {
    requestSyncOnWrite(100);
    vi.advanceTimersByTime(200);
  });

  it("debounces multiple writes into one sync", () => {
    const sync = vi.fn();
    bindSyncOnWrite(sync);
    requestSyncOnWrite(500);
    requestSyncOnWrite(500);
    requestSyncOnWrite(500);
    expect(sync).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    expect(sync).toHaveBeenCalledTimes(1);
  });

  it("queues a write made while paused and flushes after resume", () => {
    const sync = vi.fn();
    bindSyncOnWrite(sync);
    pauseSyncOnWrite(true);
    requestSyncOnWrite(100);
    vi.advanceTimersByTime(200);
    expect(sync).not.toHaveBeenCalled();
    pauseSyncOnWrite(false);
    vi.advanceTimersByTime(500);
    expect(sync).toHaveBeenCalledTimes(1);
  });

  it("clears pending timer when pause becomes true", () => {
    const sync = vi.fn();
    bindSyncOnWrite(sync);
    requestSyncOnWrite(500);
    pauseSyncOnWrite(true);
    vi.advanceTimersByTime(500);
    expect(sync).not.toHaveBeenCalled();
  });

  it("skips when offline", () => {
    const sync = vi.fn();
    bindSyncOnWrite(sync);
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => false,
    });
    requestSyncOnWrite(100);
    vi.advanceTimersByTime(200);
    expect(sync).not.toHaveBeenCalled();
  });

  it("does not fire after pause if still paused at timer fire", () => {
    const sync = vi.fn();
    bindSyncOnWrite(sync);
    requestSyncOnWrite(300);
    pauseSyncOnWrite(true);
    pauseSyncOnWrite(false);
    // previous timer was cleared on pause; need a new request
    requestSyncOnWrite(300);
    pauseSyncOnWrite(true);
    vi.advanceTimersByTime(300);
    expect(sync).not.toHaveBeenCalled();
  });
});

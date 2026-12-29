import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useSyncReconcileEpoch } from "./useSyncReconcileEpoch";

describe("useSyncReconcileEpoch", () => {
  it("bumps epoch only after dirty then syncing→synced", () => {
    let identity: unknown = { a: 1 };
    let status: "synced" | "offline" | "syncing" = "synced";

    const { result, rerender } = renderHook(() =>
      useSyncReconcileEpoch(identity, status),
    );
    expect(result.current.epoch).toBe(0);
    const gen0 = result.current.beginFetch();

    identity = { a: 2 };
    rerender();
    expect(result.current.epoch).toBe(0);
    expect(result.current.isCurrent(gen0)).toBe(false);

    status = "syncing";
    rerender();
    expect(result.current.epoch).toBe(0);

    status = "synced";
    act(() => {
      rerender();
    });
    expect(result.current.epoch).toBe(1);
  });

  it("does not bump epoch while still synced without a syncing cycle", () => {
    let identity: unknown = "v1";
    const status: "synced" | "offline" | "syncing" = "synced";
    const { result, rerender } = renderHook(() =>
      useSyncReconcileEpoch(identity, status),
    );
    identity = "v2";
    rerender();
    expect(result.current.epoch).toBe(0);
  });

  it("beginFetch invalidates prior generation", () => {
    const { result } = renderHook(() => useSyncReconcileEpoch("x", "synced"));
    const g1 = result.current.beginFetch();
    expect(result.current.isCurrent(g1)).toBe(true);
    const g2 = result.current.beginFetch();
    expect(result.current.isCurrent(g1)).toBe(false);
    expect(result.current.isCurrent(g2)).toBe(true);
  });
});

import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useMergedReadRows } from "@/shared/lib/useMergedReadQuery";

describe("useMergedReadRows", () => {
  it("merges server and store with LWW", () => {
    const query = {
      value: [{ id: "a", updated_at: 10, name: "server" }],
      loading: false,
      error: null,
    };
    const store = [{ id: "a", updated_at: 20, name: "local" }];

    const { result } = renderHook(() => useMergedReadRows(query, store));

    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.value).toEqual([
      { id: "a", updated_at: 20, name: "local" },
    ]);
  });
});

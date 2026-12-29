import { describe, expect, it } from "vitest";
import {
  clearFinanceQueryPersist,
  rqPersistStorageKey,
  shouldDehydrateFinanceQuery,
} from "@/shared/lib/queryPersist";

describe("queryPersist", () => {
  it("keys storage per user", () => {
    expect(rqPersistStorageKey("u1")).toBe("fin_tank_rq:u1");
    expect(rqPersistStorageKey(null)).toBe("fin_tank_rq:anon");
  });

  it("dehydrates only successful personal／shared queries", () => {
    expect(
      shouldDehydrateFinanceQuery({
        queryKey: ["personal", "catalog", "banks"],
        state: { status: "success" },
      } as never),
    ).toBe(true);
    expect(
      shouldDehydrateFinanceQuery({
        queryKey: ["shared", "ledgers", "list"],
        state: { status: "success" },
      } as never),
    ).toBe(true);
    expect(
      shouldDehydrateFinanceQuery({
        queryKey: ["personal", "stats", "net-worth"],
        state: { status: "pending" },
      } as never),
    ).toBe(false);
    expect(
      shouldDehydrateFinanceQuery({
        queryKey: ["other"],
        state: { status: "success" },
      } as never),
    ).toBe(false);
  });

  it("clearFinanceQueryPersist removes the user key", () => {
    const key = rqPersistStorageKey("u9");
    localStorage.setItem(key, "{}");
    clearFinanceQueryPersist("u9");
    expect(localStorage.getItem(key)).toBeNull();
  });
});

import { describe, expect, it, vi } from "vitest";
import { accessibleBookIds, accessibleLedgerIds } from "./accessible";

describe("syncPull/accessible container queries", () => {
  it("queries accessible ledger IDs via UNION of ownership and membership", async () => {
    const mockAll = vi.fn().mockResolvedValue({
      results: [{ id: "ledger_1" }, { id: "ledger_2" }],
    });
    const mockBind = vi.fn().mockReturnValue({ all: mockAll });
    const mockPrepare = vi.fn().mockReturnValue({ bind: mockBind });
    const mockDb = { prepare: mockPrepare } as unknown as D1Database;

    const ids = await accessibleLedgerIds(mockDb, "user_123");

    expect(mockPrepare).toHaveBeenCalledTimes(1);
    expect(mockPrepare.mock.calls[0][0]).toContain("UNION");
    expect(mockBind).toHaveBeenCalledWith("user_123", "user_123");
    expect(ids).toEqual(["ledger_1", "ledger_2"]);
  });

  it("queries accessible portfolio book IDs via UNION of ownership and membership", async () => {
    const mockAll = vi.fn().mockResolvedValue({
      results: [{ id: "book_1" }],
    });
    const mockBind = vi.fn().mockReturnValue({ all: mockAll });
    const mockPrepare = vi.fn().mockReturnValue({ bind: mockBind });
    const mockDb = { prepare: mockPrepare } as unknown as D1Database;

    const ids = await accessibleBookIds(mockDb, "user_456");

    expect(mockPrepare).toHaveBeenCalledTimes(1);
    expect(mockPrepare.mock.calls[0][0]).toContain("portfolio_books");
    expect(mockBind).toHaveBeenCalledWith("user_456", "user_456");
    expect(ids).toEqual(["book_1"]);
  });

  it("returns empty array if no containers found", async () => {
    const mockAll = vi.fn().mockResolvedValue({ results: [] });
    const mockBind = vi.fn().mockReturnValue({ all: mockAll });
    const mockPrepare = vi.fn().mockReturnValue({ bind: mockBind });
    const mockDb = { prepare: mockPrepare } as unknown as D1Database;

    const ids = await accessibleLedgerIds(mockDb, "user_alone");
    expect(ids).toEqual([]);
  });
});

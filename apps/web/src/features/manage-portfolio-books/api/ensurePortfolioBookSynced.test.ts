import { beforeEach, describe, expect, it, vi } from "vitest";
import { useFinanceStore } from "@/shared/model/finance/store";
import type {
  PortfolioBook,
  PortfolioMember,
} from "@/shared/model/finance/types";
import { ensurePortfolioBookSynced } from "./ensurePortfolioBookSynced";

const get = vi.fn();
const post = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
    post: (...args: unknown[]) => post(...args),
  },
}));

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

const ownerBook: PortfolioBook = {
  id: "book1",
  name: "美股",
  currency: "USD",
  status: "open",
  owner_user_id: "owner1",
  sharing_paused: 0,
  sharing_paused_at: null,
  updated_at: 1,
  is_deleted: 0,
};

describe("ensurePortfolioBookSynced", () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
    useFinanceStore.setState({
      portfolioBooks: [ownerBook],
      portfolioMembers: [] as PortfolioMember[],
    });
  });

  it("throws when book missing from store and GET", async () => {
    useFinanceStore.setState({ portfolioBooks: [] });
    get.mockReturnValue(jsonChain({ portfolioBooks: [] }));
    await expect(ensurePortfolioBookSynced("book1", "owner1")).rejects.toThrow(
      "找不到此投資簿",
    );
    expect(post).not.toHaveBeenCalled();
  });

  it("no-ops when book only on GET (RQ/slim store)", async () => {
    useFinanceStore.setState({ portfolioBooks: [] });
    get.mockReturnValue(
      jsonChain({
        portfolioBooks: [{ id: "book1", is_deleted: 0 }],
      }),
    );
    await ensurePortfolioBookSynced("book1", "owner1");
    expect(get).toHaveBeenCalledWith("portfolio-books");
    expect(post).not.toHaveBeenCalled();
  });

  it("pushes book for owner when present in store", async () => {
    post.mockReturnValue(jsonChain({ success: true, rejected: [] }));
    await ensurePortfolioBookSynced("book1", "owner1");
    expect(get).not.toHaveBeenCalled();
    expect(post).toHaveBeenCalledWith(
      "sync?scope=ledgers",
      expect.objectContaining({
        json: expect.objectContaining({
          changes: { portfolioBooks: [ownerBook] },
        }),
      }),
    );
  });
});

import { QueryClient } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "@/shared/api/queryKeys";
import {
  useBanksQuery,
  useCategoryCatalogQuery,
  useFundingLocationsQuery,
  useLedgerCategoryTemplatesQuery,
  useMergedBanks,
  useTankTypesQuery,
} from "@/shared/lib/usePersonalCatalogQuery";
import type { Bank } from "@/shared/model/finance/types";
import { createQueryClientWrapper } from "@/test/withQueryClient";

const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

function lastPath(): string {
  return String(get.mock.calls.at(-1)?.[0] ?? "");
}

describe("personal catalog facade hooks", () => {
  beforeEach(() => {
    get.mockReset();
  });

  it("loads banks from /api/banks and keeps tombstones", async () => {
    get.mockReturnValue(
      jsonChain({
        banks: [
          {
            id: "bank_ctbc",
            name: "中國信託",
            typical_statement_day: 15,
            updated_at: 10,
            is_deleted: 0,
          },
          {
            id: "bank_old",
            name: "舊行",
            typical_statement_day: null,
            updated_at: 9,
            is_deleted: 1,
          },
        ],
      }),
    );

    const { result } = renderHook(() => useBanksQuery(), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(result.current.value).toHaveLength(2));
    expect(lastPath()).toBe("banks");
    expect(result.current.value[0]).toEqual({
      id: "bank_ctbc",
      name: "中國信託",
      typical_statement_day: 15,
      updated_at: 10,
      is_deleted: 0,
    });
    expect(result.current.value[1].is_deleted).toBe(1);
    expect(result.current.error).toBeNull();
  });

  it("keeps a zero updated_at so a stale server row cannot win the overlay", async () => {
    get.mockReturnValue(
      jsonChain({
        banks: [
          {
            id: "b0",
            name: "舊資料",
            typical_statement_day: null,
            updated_at: 0,
            is_deleted: 0,
          },
        ],
      }),
    );

    const { result } = renderHook(() => useBanksQuery(), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(result.current.value).toHaveLength(1));
    expect(result.current.value[0].updated_at).toBe(0);
  });

  it("loads funding locations with the materialized balance", async () => {
    get.mockReturnValue(
      jsonChain({
        fundingLocations: [
          {
            id: "fl_ctbc",
            name: "中信活存",
            kind: "bank_account",
            bank_id: "bank_ctbc",
            currency: "TWD",
            balance: 128450.5,
            card_last4: null,
            can_pay: 1,
            updated_at: 11,
            is_deleted: 0,
          },
        ],
      }),
    );

    const { result } = renderHook(() => useFundingLocationsQuery(), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(result.current.value).toHaveLength(1));
    expect(lastPath()).toBe("funding");
    expect(result.current.value[0].balance).toBe(128450.5);
    expect(result.current.value[0].bank_id).toBe("bank_ctbc");
  });

  it("loads groups and categories from one /api/categories payload", async () => {
    get.mockReturnValue(
      jsonChain({
        groups: [{ id: "g1", name: "飲食", updated_at: 1, is_deleted: 0 }],
        categories: [
          {
            id: "c1",
            group_id: "g1",
            name: "午餐",
            type: "expense",
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      }),
    );

    const { result } = renderHook(() => useCategoryCatalogQuery(), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() =>
      expect(result.current.value.categories).toHaveLength(1),
    );
    expect(lastPath()).toBe("categories");
    expect(result.current.value.groups[0].name).toBe("飲食");
  });

  it("loads tank types from /api/tank-types without synthesizing defaults", async () => {
    get.mockReturnValue(
      jsonChain({
        tankTypes: [
          {
            id: "credit_card",
            name: "信用卡",
            classification: "liability",
            can_payoff: 1,
            can_use_for_investment: 0,
            updated_at: 4,
            is_deleted: 0,
          },
        ],
      }),
    );

    const { result } = renderHook(() => useTankTypesQuery(), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(result.current.value).toHaveLength(1));
    expect(lastPath()).toBe("tank-types");
    expect(result.current.value[0].classification).toBe("liability");
  });

  it("loads ledger category templates from /api/ledger-category-templates", async () => {
    get.mockReturnValue(
      jsonChain({
        ledgerCategoryTemplates: [
          {
            id: "tpl1",
            name: "出差",
            names: ["交通"],
            updated_at: 5,
            is_deleted: 0,
          },
          {
            id: "tpl_gone",
            name: "舊",
            names: [],
            updated_at: 1,
            is_deleted: 1,
          },
        ],
      }),
    );

    const { result } = renderHook(() => useLedgerCategoryTemplatesQuery(), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(result.current.value).toHaveLength(2));
    expect(lastPath()).toBe("ledger-category-templates");
    expect(result.current.value[0].names).toEqual(["交通"]);
    expect(result.current.value[1].is_deleted).toBe(1);
  });

  it("parses names_json when raw catalog rows omit names arrays", async () => {
    get.mockReturnValue(
      jsonChain({
        ledgerCategoryTemplates: [
          {
            id: "tpl_json",
            name: "旅遊",
            names_json: '["餐飲","交通"]',
            updated_at: 3,
            is_deleted: 0,
          },
        ],
      }),
    );

    const { result } = renderHook(() => useLedgerCategoryTemplatesQuery(), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(result.current.value).toHaveLength(1));
    expect(result.current.value[0].names).toEqual(["餐飲", "交通"]);
  });

  it("issues no request and stays on the empty default when logged out", async () => {
    const { result } = renderHook(() => useBanksQuery(false), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(get).not.toHaveBeenCalled();
    expect(result.current.value).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it("surfaces Chinese error copy and keeps the last-good value", async () => {
    get.mockReturnValueOnce(
      jsonChain({
        banks: [
          {
            id: "b1",
            name: "第一版",
            typical_statement_day: null,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      }),
    );
    const wrapper = createQueryClientWrapper();
    const { result } = renderHook(() => useBanksQuery(), { wrapper });
    await waitFor(() => expect(result.current.value).toHaveLength(1));

    get.mockReturnValue({
      json: vi.fn().mockRejectedValue(new Error("boom")),
    });
    const { result: failing } = renderHook(() => useTankTypesQuery(), {
      wrapper,
    });
    await waitFor(() => expect(failing.current.error).toBe("無法載入水箱類型"));
    expect(failing.current.value).toEqual([]);
    expect(result.current.value[0].name).toBe("第一版");
  });

  it("marks every catalog key stale when the personal prefix is invalidated", async () => {
    const client = new QueryClient();
    const keys = [
      queryKeys.personal.catalog.banks,
      queryKeys.personal.catalog.funding,
      queryKeys.personal.catalog.categories,
      queryKeys.personal.catalog.tankTypes,
    ];
    for (const key of keys) client.setQueryData(key, []);
    for (const key of keys) {
      expect(client.getQueryState(key)?.isInvalidated).toBe(false);
    }

    await client.invalidateQueries({ queryKey: queryKeys.personal.all });

    for (const key of keys) {
      expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    }
  });
});

describe("useMergedBanks", () => {
  beforeEach(() => {
    get.mockReset();
  });

  it("overlays a newer local row on the server list", async () => {
    get.mockReturnValue(
      jsonChain({
        banks: [
          {
            id: "bank_a",
            name: "伺服器",
            typical_statement_day: null,
            updated_at: 5,
            is_deleted: 0,
          },
        ],
      }),
    );
    const store: Bank[] = [
      {
        id: "bank_a",
        name: "本地新",
        typical_statement_day: null,
        updated_at: 9,
        is_deleted: 0,
      },
    ];
    const { result } = renderHook(() => useMergedBanks(store), {
      wrapper: createQueryClientWrapper(),
    });
    await waitFor(() => {
      expect(result.current.value[0]?.name).toBe("本地新");
    });
  });
});

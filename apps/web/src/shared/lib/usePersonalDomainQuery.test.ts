import { QueryClient } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "@/shared/api/queryKeys";
import {
  useBankBillPaymentsQuery,
  useInstrumentsQuery,
  useLoansCatalogQuery,
  useMergedInstruments,
  useMergedLoansCatalog,
  useSchedulesQuery,
} from "@/shared/lib/usePersonalDomainQuery";
import type { Instrument } from "@/shared/model/finance/types";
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

describe("personal domain facade hooks", () => {
  beforeEach(() => {
    get.mockReset();
  });

  it("loads instruments from /api/instruments and keeps tombstones", async () => {
    get.mockReturnValue(
      jsonChain({
        instruments: [
          {
            id: "inst_0050",
            symbol: "0050",
            name: "元大台灣50",
            currency: "TWD",
            asset_class: "etf",
            last_price: 185.5,
            last_price_at: 10,
            updated_at: 10,
            is_deleted: 0,
          },
          {
            id: "inst_old",
            symbol: "OLD",
            name: "舊標的",
            currency: "TWD",
            asset_class: "stock",
            last_price: 0,
            last_price_at: 0,
            updated_at: 9,
            is_deleted: 1,
          },
        ],
      }),
    );

    const { result } = renderHook(() => useInstrumentsQuery(), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(result.current.value).toHaveLength(2));
    expect(lastPath()).toBe("instruments");
    expect(result.current.value[0].symbol).toBe("0050");
    expect(result.current.value[1].is_deleted).toBe(1);
    expect(result.current.error).toBeNull();
  });

  it("loads loans and rate periods from /api/loans", async () => {
    get.mockReturnValue(
      jsonChain({
        loans: [
          {
            id: "loan1",
            name: "房貸",
            kind: "mortgage",
            currency: "TWD",
            original_principal: 1000000,
            balance: 900000,
            payment_amount: 8000,
            term_months: 240,
            payment_day: 5,
            debit_funding_id: "fl1",
            interest_category_id: "c1",
            principal_category_id: "c2",
            fee_category_id: null,
            start_date: "2024-01-01",
            end_date: "2044-01-01",
            grace_end_date: null,
            debit_from_date: "2026-01-01",
            status: "open",
            note: null,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        loanRatePeriods: [
          {
            id: "lrp1",
            loan_id: "loan1",
            effective_from: "2024-01-01",
            annual_rate_pct: 2.15,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      }),
    );

    const { result } = renderHook(() => useLoansCatalogQuery(), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(result.current.value.loans).toHaveLength(1));
    expect(lastPath()).toBe("loans");
    expect(result.current.value.loanRatePeriods[0].annual_rate_pct).toBe(2.15);
  });

  it("loads schedules from /api/schedules", async () => {
    get.mockReturnValue(
      jsonChain({
        schedules: [
          {
            id: "s1",
            name: "房租",
            kind: "cash",
            amount: 12000,
            source_funding_id: "fl1",
            currency: "TWD",
            frequency: "monthly",
            interval: 1,
            interval_years: 0,
            interval_months: 0,
            interval_weeks: 0,
            interval_days: 0,
            start_date: "2026-01-01",
            timezone: "Asia/Taipei",
            rule_model: "v2",
            is_paused: 0,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      }),
    );

    const { result } = renderHook(() => useSchedulesQuery(), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(result.current.value).toHaveLength(1));
    expect(lastPath()).toBe("schedules");
    expect(result.current.value[0].name).toBe("房租");
    expect(result.current.value[0].rule_model).toBe("v2");
  });

  it("loads bank bill payments with TWD normalization", async () => {
    get.mockReturnValue(
      jsonChain({
        bankBillPayments: [
          {
            id: "bbp1",
            bank_id: "bank_a",
            bill_year_month: "2026-08",
            amount: 3200,
            currency: "TWD",
            debit_funding_id: "fl1",
            paid_at: 1758700000000,
            note: "八月帳單",
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      }),
    );

    const { result } = renderHook(() => useBankBillPaymentsQuery(), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(result.current.value).toHaveLength(1));
    expect(lastPath()).toBe("bank-bill-payments");
    expect(result.current.value[0].currency).toBe("TWD");
    expect(result.current.value[0].amount).toBe(3200);
  });

  it("issues no request when logged out", async () => {
    const { result } = renderHook(() => useInstrumentsQuery(false), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(get).not.toHaveBeenCalled();
    expect(result.current.value).toEqual([]);
  });

  it("surfaces Chinese error copy and keeps the last-good value", async () => {
    get.mockReturnValueOnce(
      jsonChain({
        instruments: [
          {
            id: "i1",
            symbol: "0050",
            name: "第一版",
            currency: "TWD",
            asset_class: "etf",
            last_price: 1,
            last_price_at: 1,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      }),
    );
    const wrapper = createQueryClientWrapper();
    const { result } = renderHook(() => useInstrumentsQuery(), { wrapper });
    await waitFor(() => expect(result.current.value).toHaveLength(1));

    get.mockReturnValue({
      json: vi.fn().mockRejectedValue(new Error("boom")),
    });
    const { result: failing } = renderHook(() => useSchedulesQuery(), {
      wrapper,
    });
    await waitFor(() => expect(failing.current.error).toBe("無法載入排程"));
    expect(result.current.value[0].name).toBe("第一版");
  });

  it("marks every domain catalog key stale when the personal prefix is invalidated", async () => {
    const client = new QueryClient();
    const keys = [
      queryKeys.personal.catalog.instruments,
      queryKeys.personal.catalog.positions,
      queryKeys.personal.catalog.loans,
      queryKeys.personal.catalog.schedules,
      queryKeys.personal.catalog.bankBillPayments,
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

describe("useMergedInstruments", () => {
  beforeEach(() => {
    get.mockReset();
  });

  it("overlays a newer local row on the server list", async () => {
    get.mockReturnValue(
      jsonChain({
        instruments: [
          {
            id: "inst_a",
            symbol: "0050",
            name: "伺服器",
            currency: "TWD",
            asset_class: "etf",
            last_price: 100,
            last_price_at: 1,
            updated_at: 5,
            is_deleted: 0,
          },
        ],
      }),
    );
    const store: Instrument[] = [
      {
        id: "inst_a",
        symbol: "0050",
        name: "本地新",
        currency: "TWD",
        asset_class: "etf",
        last_price: 110,
        last_price_at: 2,
        updated_at: 9,
        is_deleted: 0,
      },
    ];
    const { result } = renderHook(() => useMergedInstruments(store), {
      wrapper: createQueryClientWrapper(),
    });
    await waitFor(() => {
      expect(result.current.value[0]?.name).toBe("本地新");
    });
  });
});

describe("useMergedLoansCatalog", () => {
  beforeEach(() => {
    get.mockReset();
  });

  it("merges loans and rate periods independently", async () => {
    get.mockReturnValue(
      jsonChain({
        loans: [
          {
            id: "loan1",
            name: "伺服器",
            kind: "other",
            currency: "TWD",
            original_principal: 1,
            balance: 1,
            payment_amount: 1,
            term_months: 1,
            payment_day: 1,
            debit_funding_id: "f",
            interest_category_id: "c1",
            principal_category_id: "c2",
            fee_category_id: null,
            start_date: "2024-01-01",
            end_date: "2044-01-01",
            grace_end_date: null,
            debit_from_date: "2026-01-01",
            status: "open",
            note: null,
            updated_at: 5,
            is_deleted: 0,
          },
        ],
        loanRatePeriods: [],
      }),
    );
    const { result } = renderHook(
      () =>
        useMergedLoansCatalog(
          [
            {
              id: "loan1",
              name: "本地新",
              kind: "other",
              currency: "TWD",
              original_principal: 1,
              balance: 1,
              payment_amount: 1,
              term_months: 1,
              payment_day: 1,
              debit_funding_id: "f",
              interest_category_id: "c1",
              principal_category_id: "c2",
              fee_category_id: null,
              start_date: "2024-01-01",
              end_date: "2044-01-01",
              grace_end_date: null,
              debit_from_date: "2026-01-01",
              status: "open",
              note: null,
              updated_at: 9,
              is_deleted: 0,
            },
          ],
          [],
        ),
      { wrapper: createQueryClientWrapper() },
    );
    await waitFor(() => {
      expect(result.current.value.loans[0]?.name).toBe("本地新");
    });
  });
});

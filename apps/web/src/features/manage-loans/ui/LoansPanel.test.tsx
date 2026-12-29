import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import LoansPanel from "@/features/manage-loans/ui/LoansPanel";
import { useFinanceStore } from "@/shared/model/finance/financeStore";
import { loanPaymentTxId } from "@/shared/model/finance/loanEngine";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { withQueryClient } from "@/test/withQueryClient";

async function renderLoans(searchParams = "") {
  const urlEvents: Array<{ searchParams: URLSearchParams; options: unknown }> =
    [];
  const view = render(
    withQueryClient(
      <NuqsTestingAdapter
        searchParams={searchParams}
        onUrlUpdate={(e) => {
          urlEvents.push({
            searchParams: e.searchParams,
            options: e.options,
          });
        }}
      >
        <LoansPanel />
      </NuqsTestingAdapter>,
    ),
  );
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  return { ...view, urlEvents };
}

const loan2 = {
  id: "loan2",
  name: "信貸乙",
  kind: "personal_credit" as const,
  currency: "TWD" as const,
  original_principal: 500000,
  balance: 400000,
  payment_amount: 10000,
  term_months: 60,
  payment_day: 5,
  debit_funding_id: "cash",
  interest_category_id: "int",
  principal_category_id: "prin",
  fee_category_id: null,
  start_date: "2022-01-01",
  end_date: "2027-01-01",
  grace_end_date: null,
  debit_from_date: "2022-01-01",
  status: "open" as const,
  note: null,
  updated_at: 1,
  is_deleted: 0,
};

describe("LoansPanel workspace dialog", () => {
  beforeEach(() => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      fundingLocations: [
        {
          id: "cash",
          name: "現金",
          kind: "cash",
          bank_id: null,
          currency: "TWD",
          balance: 0,
          card_last4: null,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      categories: [
        {
          id: "int",
          group_id: "g1",
          name: "利息",
          type: "expense",
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "prin",
          group_id: "g1",
          name: "本金",
          type: "expense",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      loans: [
        {
          id: "loan1",
          name: "房貸甲",
          kind: "mortgage",
          currency: "TWD",
          original_principal: 1000000,
          balance: 900000,
          payment_amount: 20000,
          term_months: 240,
          payment_day: 1,
          debit_funding_id: "cash",
          interest_category_id: "int",
          principal_category_id: "prin",
          fee_category_id: null,
          start_date: "2020-01-01",
          end_date: "2040-01-01",
          grace_end_date: null,
          debit_from_date: "2020-01-01",
          status: "open",
          note: null,
          updated_at: 1,
          is_deleted: 0,
        },
        loan2,
      ],
      loanRatePeriods: [
        {
          id: "rp1",
          loan_id: "loan1",
          effective_from: "2020-01-01",
          annual_rate_pct: 2.1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "rp2",
          loan_id: "loan2",
          effective_from: "2022-01-01",
          annual_rate_pct: 3.5,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      transactions: [
        {
          id: loanPaymentTxId("loan1", "2021-07-01", "interest"),
          date: "2021-07-01",
          category_id: "int",
          amount: -1500,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: "貸款利息",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("opens workspace dialog with detail and manage", async () => {
    const user = userEvent.setup();
    const { urlEvents } = await renderLoans();
    await user.click(screen.getByRole("button", { name: /房貸甲/ }));

    const dialog = screen.getByRole("dialog", { name: "貸款管理" });
    const detail = within(dialog).getByRole("region", {
      name: /貸款詳情：房貸甲/,
    });
    expect(within(detail).getByText("房貸甲")).toBeTruthy();
    expect(within(detail).queryByRole("heading", { name: "明細" })).toBeNull();
    const timeline = within(dialog).getByRole("region", { name: "貸款明細" });
    expect(
      within(timeline).getByRole("heading", { name: "明細" }),
    ).toBeTruthy();
    expect(within(timeline).getByTestId("loan-timeline-rp1")).toHaveTextContent(
      /利率/,
    );
    expect(
      within(timeline).getByTestId(
        "loan-timeline-loantx-loan1-2021-07-01-interest",
      ),
    ).toHaveTextContent(/利息/);
    expect(
      within(dialog).getByRole("heading", { name: "提前清償" }),
    ).toBeTruthy();
    expect(
      within(dialog).getByRole("heading", { name: /房貸甲 · 管理/ }),
    ).toBeTruthy();
    expect(
      within(dialog).getByRole("navigation", { name: "貸款列表" }),
    ).toBeTruthy();
    expect(urlEvents.some((e) => e.searchParams.get("loan") === "loan1")).toBe(
      true,
    );
  });

  it("switches loans inside dialog without closing", async () => {
    const user = userEvent.setup();
    await renderLoans();
    await user.click(screen.getByRole("button", { name: /房貸甲/ }));
    const dialog = screen.getByRole("dialog", { name: "貸款管理" });
    const nav = within(dialog).getByRole("navigation", { name: "貸款列表" });
    await user.click(within(nav).getByRole("button", { name: /信貸乙/ }));
    expect(screen.getByRole("dialog", { name: "貸款管理" })).toBeTruthy();
    expect(
      within(dialog).getByRole("region", { name: /貸款詳情：信貸乙/ }),
    ).toBeTruthy();
    expect(
      within(dialog).queryByRole("region", { name: /貸款詳情：房貸甲/ }),
    ).toBeNull();
    expect(
      within(dialog).getByRole("heading", { name: /信貸乙 · 管理/ }),
    ).toBeTruthy();
  });

  it("restores workspace dialog from ?loan=", async () => {
    await renderLoans("?loan=loan1&tab=loans");
    const dialog = screen.getByRole("dialog", { name: "貸款管理" });
    expect(
      within(dialog).getByRole("region", { name: /貸款詳情：房貸甲/ }),
    ).toBeTruthy();
    expect(
      within(dialog).getByRole("heading", { name: "提前清償" }),
    ).toBeTruthy();
  });

  it("clears invalid loan id from URL", async () => {
    const { urlEvents } = await renderLoans("?loan=nope");
    expect(screen.queryByRole("dialog", { name: "貸款管理" })).toBeNull();
    await waitFor(() => {
      expect(urlEvents.some((e) => !e.searchParams.get("loan"))).toBe(true);
    });
  });
});

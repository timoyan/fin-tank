// @vitest-environment jsdom
import {
  act,
  render as rtlRender,
  screen,
  within,
} from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactElement, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { i18n } from "@/shared/i18n";
import { useFinanceStore } from "@/shared/model/finance/store";
import { createQueryClientWrapper } from "@/test/withQueryClient";
import { LoanDetailView, LoanTimelinePanel } from "./LoanDetailView";
import { LoanManagePanel } from "./LoanManagePanel";
import LoansPanel from "./LoansPanel";

const QueryWrapper = createQueryClientWrapper();

function LoansTestWrapper({ children }: { children: ReactNode }) {
  return (
    <QueryWrapper>
      <NuqsTestingAdapter>{children}</NuqsTestingAdapter>
    </QueryWrapper>
  );
}

const render = (ui: ReactElement) =>
  rtlRender(ui, { wrapper: LoansTestWrapper });

const sampleLoan = {
  id: "loan-1",
  name: "自住房貸 A",
  kind: "mortgage" as const,
  currency: "TWD" as const,
  original_principal: 10000000,
  balance: 8500000,
  payment_amount: 42000,
  term_months: 360,
  payment_day: 5,
  debit_funding_id: "tank-1",
  interest_category_id: "cat-int",
  principal_category_id: "cat-pri",
  fee_category_id: null,
  start_date: "2024-01-01",
  end_date: "2054-01-01",
  grace_end_date: "2026-01-01",
  debit_from_date: "2024-01-01",
  status: "open" as const,
  note: null,
  updated_at: 1700000000000,
  is_deleted: 0 as const,
};

const sampleRates = [
  {
    id: "rate-1",
    loan_id: "loan-1",
    effective_from: "2024-01-01",
    annual_rate_pct: 2.15,
    updated_at: 1700000000000,
    is_deleted: 0 as const,
  },
];

describe("Loans i18n", () => {
  it("renders LoansPanel in en and zh-TW with live switching and verbatim loan name", async () => {
    useFinanceStore.setState({
      loans: [sampleLoan],
      loanRatePeriods: sampleRates,
    });

    await i18n.changeLanguage("en");
    render(<LoansPanel />);

    expect(screen.getByRole("heading", { name: "Loans" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Add Loan" })).toBeVisible();
    expect(screen.getByText(/自住房貸 A/)).toBeVisible();
    expect(screen.getByText(/Mortgage/)).toBeVisible();
    expect(screen.getByText(/Grace until 2026-01-01/)).toBeVisible();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });

    expect(screen.getByRole("heading", { name: "貸款" })).toBeVisible();
    expect(screen.getByRole("button", { name: "新增貸款" })).toBeVisible();
    expect(screen.getByText(/自住房貸 A/)).toBeVisible();
    expect(screen.getByText("· 房貸")).toBeVisible();
    expect(screen.getByText(/寬限至 2026-01-01/)).toBeVisible();
  });

  it("renders LoanDetailView, LoanManagePanel, and LoanTimelinePanel in en and zh-TW live", async () => {
    const timelineTxs = [
      {
        id: "loantx-loan-1-2026-01-interest",
        date: "2026-01-05",
        category_id: "cat-int",
        amount: -15000,
        source_funding_id: "tank-1",
        dest_funding_id: null,
        description: null,
        currency: "TWD" as const,
        exchange_rate: 1,
        updated_at: 1700000000000,
        is_deleted: 0 as const,
      },
      {
        id: "loantx-loan-1-2026-01-principal",
        date: "2026-01-05",
        category_id: "cat-pri",
        amount: -27000,
        source_funding_id: "tank-1",
        dest_funding_id: null,
        description: null,
        currency: "TWD" as const,
        exchange_rate: 1,
        updated_at: 1700000000000,
        is_deleted: 0 as const,
      },
      {
        id: "loantx-loan-1-prepay-1-fee",
        date: "2026-02-01",
        category_id: "cat-int",
        amount: -500,
        source_funding_id: "tank-1",
        dest_funding_id: null,
        description: null,
        currency: "TWD" as const,
        exchange_rate: 1,
        updated_at: 1700000000000,
        is_deleted: 0 as const,
      },
    ];

    await i18n.changeLanguage("en");
    render(
      <>
        <LoanDetailView
          loan={sampleLoan}
          loanRatePeriods={sampleRates}
          fundingLocations={[]}
          categories={[]}
        />
        <LoanManagePanel
          selected={sampleLoan}
          loanRatePeriods={sampleRates}
          onAdjustRate={vi.fn()}
          onPrepay={vi.fn()}
          onDelete={vi.fn()}
        />
        <LoanTimelinePanel
          loanId={sampleLoan.id}
          loanRatePeriods={sampleRates}
          transactions={timelineTxs}
        />
      </>,
    );

    expect(screen.getByRole("heading", { name: "Loan Details" })).toBeVisible();
    expect(screen.getByText("360 mo")).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Add Rate Period" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Confirm Prepayment" }),
    ).toBeVisible();
    const enTimeline = within(
      screen.getByRole("region", { name: "Loan timeline" }),
    );
    expect(enTimeline.getByRole("heading", { name: "Timeline" })).toBeVisible();
    expect(enTimeline.getByText(/Interest Rate/)).toBeVisible();
    expect(enTimeline.getByText(/Prepayment \(Fee\)/)).toBeVisible();
    expect(screen.getByText(/2024-01-01 – 2054-01-01/)).toBeVisible();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });

    expect(screen.getByRole("heading", { name: "貸款詳情" })).toBeVisible();
    expect(screen.getByText("360 月")).toBeVisible();
    expect(screen.getByRole("button", { name: "新增利率段" })).toBeVisible();
    expect(screen.getByRole("button", { name: "確認清償" })).toBeVisible();
    const zhTimeline = within(screen.getByRole("region", { name: "貸款明細" }));
    expect(zhTimeline.getByRole("heading", { name: "明細" })).toBeVisible();
    expect(zhTimeline.getByText(/利率/)).toBeVisible();
    expect(zhTimeline.getByText(/提前清償（手續費）/)).toBeVisible();
  });
});

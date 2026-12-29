/** @vitest-environment node */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  parseLoanStatusFilter,
  parseNetWorthLimit,
  readDividendYear,
  readLoans,
  readNetWorthHistory,
  readPortfolioHoldings,
  readRetirementSummary,
  resolveActiveLoanRatePct,
} from "./chatReadDomains";
import type {
  DomainInstrument,
  DomainLoan,
  DomainLoanRatePeriod,
  DomainPosition,
  DomainRetirementPlan,
} from "./personalDomain";

const mocks = vi.hoisted(() => ({
  loadExchangeRates: vi.fn(),
  listFundingLocations: vi.fn(),
  getDividendYearStats: vi.fn(),
  listNetWorthSnapshots: vi.fn(),
  listInstruments: vi.fn(),
  listPositions: vi.fn(),
  listLoansWithRates: vi.fn(),
  listRetirementDomain: vi.fn(),
  sharedEquityForUser: vi.fn(),
}));

vi.mock("./mcp/projections", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./mcp/projections")>()),
  loadExchangeRates: mocks.loadExchangeRates,
}));
vi.mock("./mcp/catalog", () => ({
  listFundingLocations: mocks.listFundingLocations,
}));
vi.mock("./mcp/dividendYearStats", () => ({
  getDividendYearStats: mocks.getDividendYearStats,
}));
vi.mock("./mcp/netWorthHistory", () => ({
  listNetWorthSnapshots: mocks.listNetWorthSnapshots,
}));
vi.mock("./personalDomain", () => ({
  listInstruments: mocks.listInstruments,
  listPositions: mocks.listPositions,
  listLoansWithRates: mocks.listLoansWithRates,
  listRetirementDomain: mocks.listRetirementDomain,
}));
vi.mock("./sharedEquity", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./sharedEquity")>()),
  sharedEquityForUser: mocks.sharedEquityForUser,
}));

function makeDb(
  books: Array<{
    id: string;
    currency: string;
    is_deleted: number;
    status: string;
  }> = [],
  events: Array<{
    book_id: string;
    member_user_id: string | null;
    kind: string;
    amount: number;
    is_deleted: number;
  }> = [],
): D1Database {
  return {
    prepare(sql: string) {
      return {
        bind() {
          return {
            async all() {
              if (sql.includes("FROM portfolio_books")) {
                return { results: books };
              }
              if (sql.includes("FROM portfolio_capital_events")) {
                return { results: events };
              }
              return { results: [] };
            },
          };
        },
      };
    },
  } as unknown as D1Database;
}

function makeInstrument(
  overrides: Partial<DomainInstrument> &
    Pick<DomainInstrument, "id" | "symbol">,
): DomainInstrument {
  return {
    name: overrides.symbol,
    currency: "TWD",
    asset_class: "stock",
    last_price: 100,
    last_price_at: 0,
    data_source_provider: null,
    data_source_code: null,
    last_synced_nav_date: null,
    updated_at: 0,
    is_deleted: 0,
    ...overrides,
  };
}

function makePosition(
  overrides: Partial<DomainPosition> &
    Pick<DomainPosition, "id" | "instrument_id">,
): DomainPosition {
  return {
    quantity: 10,
    cost_basis: 800,
    updated_at: 0,
    is_deleted: 0,
    ...overrides,
  };
}

function makeLoan(
  overrides: Partial<DomainLoan> & Pick<DomainLoan, "id" | "name">,
): DomainLoan {
  return {
    kind: "mortgage",
    currency: "TWD",
    original_principal: 1000000,
    balance: 800000,
    payment_amount: 10000,
    term_months: 120,
    payment_day: 15,
    debit_funding_id: "f1",
    interest_category_id: "c1",
    principal_category_id: "c2",
    fee_category_id: null,
    start_date: "2024-01-15",
    end_date: "2034-01-15",
    grace_end_date: null,
    debit_from_date: "2024-02-15",
    status: "open",
    note: null,
    updated_at: 0,
    is_deleted: 0,
    ...overrides,
  };
}

function makePlan(
  overrides: Partial<DomainRetirementPlan> = {},
): DomainRetirementPlan {
  return {
    id: "default",
    birth_year: 1990,
    target_retirement_age: 60,
    life_expectancy_age: 90,
    pre_retire_monthly_contribution: 30000,
    post_retire_monthly_expense: 50000,
    inflation_rate_pct: 2,
    cash_return_pct: 1.5,
    invest_pre_return_pct: 6,
    invest_post_return_pct: 4,
    display_mode: "real",
    target_mode: "living_expense",
    swr_pct: 4,
    deduct_pensions_from_target: true,
    target_monthly_passive_income_twd: 60000,
    target_final_asset_twd: 10000000,
    final_asset_checkpoint: "life_expectancy",
    linked_funding_ids: [],
    linked_instrument_ids: [],
    linked_book_ids: [],
    labor_insurance: { enabled: false },
    labor_pension: { enabled: false },
    national_pension: { enabled: false },
    updated_at: 0,
    is_deleted: 0,
    ...overrides,
  };
}

beforeEach(() => {
  for (const m of Object.values(mocks)) m.mockReset();
  mocks.loadExchangeRates.mockResolvedValue({ USD: 0.03125 }); // 1 USD = 32 TWD
});

describe("readPortfolioHoldings", () => {
  it("aggregates multi-lot multi-currency holdings and separates shared book equity", async () => {
    mocks.listInstruments.mockResolvedValue([
      makeInstrument({
        id: "i1",
        symbol: "0050",
        name: "元大台灣50",
        asset_class: "etf",
        currency: "TWD",
        last_price: 200,
      }),
      makeInstrument({
        id: "i2",
        symbol: "AAPL",
        name: "Apple",
        asset_class: "stock",
        currency: "USD",
        last_price: 100,
      }),
      makeInstrument({
        id: "i3",
        symbol: "ZERO",
        currency: "TWD",
        last_price: 50,
      }),
    ]);
    mocks.listPositions.mockResolvedValue([
      makePosition({
        id: "p1",
        instrument_id: "i1",
        quantity: 100,
        cost_basis: 15000,
      }),
      makePosition({
        id: "p2",
        instrument_id: "i1",
        quantity: 50,
        cost_basis: 5000,
      }),
      makePosition({
        id: "p3",
        instrument_id: "i2",
        quantity: 10,
        cost_basis: 800,
      }),
      makePosition({
        id: "p4",
        instrument_id: "i3",
        quantity: 0,
        cost_basis: 0,
      }),
    ]);
    mocks.sharedEquityForUser.mockResolvedValue(120000);

    const out = await readPortfolioHoldings(makeDb(), "u1");
    expect(out.holding_count).toBe(2);
    expect(out.truncated).toBe(false);
    expect(out.shared_books_equity_twd).toBe(120000);
    // AAPL: 10 * 100 = 1000 USD = 32000 TWD; cost 800 USD = 25600 TWD -> pnl 6400 (25%)
    // 0050: 150 * 200 = 30000 TWD; cost 20000 TWD -> pnl 10000 (50%)
    expect(out.holdings[0]).toMatchObject({
      symbol: "AAPL",
      market_value_twd: 32000,
      cost_twd: 25600,
      unrealized_pnl_twd: 6400,
      return_pct: 25,
    });
    expect(out.holdings[1]).toMatchObject({
      symbol: "0050",
      quantity: 150,
      market_value_twd: 30000,
      cost_twd: 20000,
      unrealized_pnl_twd: 10000,
      return_pct: 50,
    });
    expect(out.total_market_twd).toBe(62000);
    expect(out.total_cost_twd).toBe(45600);
    expect(out.total_unrealized_pnl_twd).toBe(16400);
  });

  it("caps holdings at 25 and flags truncated", async () => {
    const insts = Array.from({ length: 28 }, (_, i) =>
      makeInstrument({ id: `i${i}`, symbol: `S${i}`, last_price: 100 + i }),
    );
    const pos = Array.from({ length: 28 }, (_, i) =>
      makePosition({
        id: `p${i}`,
        instrument_id: `i${i}`,
        quantity: 1,
        cost_basis: 50,
      }),
    );
    mocks.listInstruments.mockResolvedValue(insts);
    mocks.listPositions.mockResolvedValue(pos);
    mocks.sharedEquityForUser.mockResolvedValue(0);

    const out = await readPortfolioHoldings(makeDb(), "u1");
    expect(out.holding_count).toBe(28);
    expect(out.truncated).toBe(true);
    expect(out.holdings).toHaveLength(25);
  });
});

describe("readDividendYear", () => {
  it("wraps getDividendYearStats with cash/DRIP split, non-zero months, and top 15 cap", async () => {
    mocks.getDividendYearStats.mockResolvedValue({
      year: 2026,
      total_twd: 48500,
      cash_twd: 42500,
      drip_twd: 6000,
      payout_count: 8,
      cash_count: 7,
      drip_count: 1,
      month_totals_twd: { "2026-01": 0, "2026-03": 12000, "2026-09": 36500 },
      totals_by_currency: {},
      annual_totals_by_currency: {},
      instruments: Array.from({ length: 18 }, (_, i) => ({
        instrument_id: `i${i}`,
        label: `ETF-${i}`,
        currency: "TWD",
        total_twd: 1000 - i,
        total_native: 1000 - i,
        cash_twd: 900 - i,
        drip_twd: 100,
        payout_count: 1,
        share_percent: 5.55,
        month_twd: {},
        month_native: {},
      })),
      items: [],
    });

    const out = await readDividendYear(makeDb(), "u1", 2026);
    expect(out.total_twd).toBe(48500);
    expect(out.cash_twd).toBe(42500);
    expect(out.drip_twd).toBe(6000);
    expect(out.by_month_twd).toEqual({ "2026-03": 12000, "2026-09": 36500 });
    expect(out.instrument_count).toBe(18);
    expect(out.truncated).toBe(true);
    expect(out.top_instruments).toHaveLength(15);
    expect(out.top_instruments[0]?.share_percent).toBe(5.6);
  });
});

describe("readLoans", () => {
  it("validates status filter and resolves active rate periods", () => {
    expect(parseLoanStatusFilter(undefined)).toBe("open");
    expect(parseLoanStatusFilter("paid_off")).toBe("paid_off");
    expect(parseLoanStatusFilter("all")).toBe("all");
    expect(parseLoanStatusFilter("invalid")).toBeNull();

    const periods: DomainLoanRatePeriod[] = [
      {
        id: "r1",
        loan_id: "l1",
        effective_from: "2024-01-01",
        annual_rate_pct: 2.0,
        updated_at: 0,
        is_deleted: 0,
      },
      {
        id: "r2",
        loan_id: "l1",
        effective_from: "2026-01-01",
        annual_rate_pct: 2.185,
        updated_at: 0,
        is_deleted: 0,
      },
      {
        id: "r3",
        loan_id: "l1",
        effective_from: "2027-01-01",
        annual_rate_pct: 2.5,
        updated_at: 0,
        is_deleted: 0,
      },
    ];
    expect(resolveActiveLoanRatePct(periods, "2026-12-20")).toBe(2.185);
    expect(resolveActiveLoanRatePct(periods, "2023-01-01")).toBe(2.0);
    expect(resolveActiveLoanRatePct([], "2026-12-20")).toBeNull();
  });

  it("computes open_total_balance_twd and respects status filter", async () => {
    mocks.listLoansWithRates.mockResolvedValue({
      loans: [
        makeLoan({ id: "l1", name: "房貸", balance: 4000000, status: "open" }),
        makeLoan({
          id: "l2",
          name: "美金借款",
          currency: "USD",
          balance: 1000,
          status: "open",
        }),
        makeLoan({ id: "l3", name: "車貸", balance: 0, status: "paid_off" }),
      ],
      loanRatePeriods: [
        {
          id: "r1",
          loan_id: "l1",
          effective_from: "2025-01-01",
          annual_rate_pct: 2.185,
          updated_at: 0,
          is_deleted: 0,
        },
      ],
    });

    const open = await readLoans(
      makeDb(),
      "u1",
      "open",
      Date.parse("2026-12-20T04:00:00Z"),
    );
    expect(open.open_count).toBe(2);
    expect(open.count).toBe(2);
    expect(open.open_total_balance_twd).toBe(4032000);
    expect(open.loans[0]?.annual_rate_pct).toBe(2.185);

    const paid = await readLoans(makeDb(), "u1", "paid_off");
    expect(paid.count).toBe(1);
    expect(paid.loans[0]?.name).toBe("車貸");
    expect(paid.open_total_balance_twd).toBe(4032000);
  });
});

describe("readRetirementSummary", () => {
  const NOW_MS = Date.parse("2026-12-20T04:00:00Z");

  it("returns configured: false when no active retirement plan exists", async () => {
    mocks.listRetirementDomain.mockResolvedValue({
      retirementPlans: [],
      retirementExternalAssets: [],
      retirementCashflowEvents: [],
    });
    const out = await readRetirementSummary(makeDb(), "u1", NOW_MS);
    expect(out.configured).toBe(false);
  });

  it("computes living_expense target and Taiwanese pension formulas accurately", async () => {
    mocks.listRetirementDomain.mockResolvedValue({
      retirementPlans: [
        makePlan({
          birth_year: 1990,
          target_mode: "living_expense",
          post_retire_monthly_expense: 50000,
          swr_pct: 4,
          deduct_pensions_from_target: true,
          linked_funding_ids: ["f1"],
          linked_instrument_ids: ["i1"],
          linked_book_ids: ["b1"],
          labor_insurance: {
            enabled: true,
            accumulatedYears: 10,
            futureContributeYears: 10,
            avgMonthlySalary: 45800,
            claimAge: 65,
            haircutPct: 100,
          },
          labor_pension: {
            enabled: true,
            currentBalance: 500000,
            monthlySalary: 60000,
            employerRatePct: 6,
            voluntaryRatePct: 0,
            futureContributeYears: 0,
            expectedReturnPct: 0,
            payoutMode: "monthly",
            claimAge: 60,
            annuityYears: 20,
          },
          national_pension: {
            enabled: false,
          },
        }),
      ],
      retirementExternalAssets: [
        {
          id: "e1",
          name: "儲蓄險",
          category: "insurance",
          current_value_twd: 200000,
          expected_return_pct: 2,
          note: null,
          updated_at: 0,
          is_deleted: 0,
        },
      ],
      retirementCashflowEvents: [],
    });
    mocks.listFundingLocations.mockResolvedValue([
      {
        id: "f1",
        name: "活存",
        kind: "cash",
        currency: "TWD",
        balance_native: 1000000,
        can_payoff: 0,
        can_use_for_investment: 1,
        bank_name: null,
        classification: "asset",
      },
    ]);
    mocks.listInstruments.mockResolvedValue([
      makeInstrument({ id: "i1", symbol: "0050", last_price: 200 }),
    ]);
    mocks.listPositions.mockResolvedValue([
      makePosition({
        id: "p1",
        instrument_id: "i1",
        quantity: 5000,
        cost_basis: 700000,
      }),
    ]);
    mocks.listLoansWithRates.mockResolvedValue({
      loans: [],
      loanRatePeriods: [],
    });

    const db = makeDb(
      [{ id: "b1", currency: "TWD", is_deleted: 0, status: "active" }],
      [
        {
          book_id: "b1",
          member_user_id: "u1",
          kind: "contribute",
          amount: 300000,
          is_deleted: 0,
        },
      ],
    );

    const out = await readRetirementSummary(db, "u1", NOW_MS);
    expect(out.configured).toBe(true);
    if (!out.configured) return;

    // liquid pool = 1,000,000 + 1,000,000 + 300,000 + 200,000 = 2,500,000
    expect(out.liquid_pool_twd).toBe(2500000);
    // current pool = 2,500,000 + 500,000 = 3,000,000
    expect(out.current_pool_twd).toBe(3000000);
    // labor insurance: round(45800 * 20 * 0.0155) = 14198
    expect(out.pension_breakdown_twd.labor_insurance_monthly_twd).toBe(14198);
    // labor pension: round(500000 / 240) = 2083
    expect(out.pension_breakdown_twd.labor_pension_monthly_twd).toBe(2083);
    expect(out.total_monthly_pension_twd).toBe(16281);
    // gap = 50000 - 16281 = 33719; target = round(33719 * 12 * 25) = 10,115,700
    expect(out.fire_target_twd).toBe(10115700);
    expect(out.fire_progress_pct).toBe(24.7);
  });

  it("supports passive_income and final_asset modes", async () => {
    mocks.listFundingLocations.mockResolvedValue([
      {
        id: "f1",
        name: "現金",
        kind: "cash",
        currency: "TWD",
        balance_native: 1000000,
        can_payoff: 0,
        can_use_for_investment: 1,
        bank_name: null,
        classification: "asset",
      },
    ]);
    mocks.listInstruments.mockResolvedValue([]);
    mocks.listPositions.mockResolvedValue([]);
    mocks.listLoansWithRates.mockResolvedValue({
      loans: [],
      loanRatePeriods: [],
    });

    // passive_income mode
    mocks.listRetirementDomain.mockResolvedValue({
      retirementPlans: [
        makePlan({
          target_mode: "passive_income",
          target_monthly_passive_income_twd: 40000,
          swr_pct: 4,
          deduct_pensions_from_target: false,
          linked_funding_ids: ["f1"],
        }),
      ],
      retirementExternalAssets: [],
      retirementCashflowEvents: [],
    });
    const passive = await readRetirementSummary(makeDb(), "u1", NOW_MS);
    expect(passive.configured).toBe(true);
    if (passive.configured) {
      expect(passive.fire_target_twd).toBe(12000000);
      expect(passive.fire_progress_pct).toBe(8.3);
    }

    // final_asset mode
    mocks.listRetirementDomain.mockResolvedValue({
      retirementPlans: [
        makePlan({
          birth_year: 1990,
          target_retirement_age: 37,
          life_expectancy_age: 38,
          pre_retire_monthly_contribution: 10000,
          post_retire_monthly_expense: 0,
          inflation_rate_pct: 0,
          cash_return_pct: 0,
          invest_pre_return_pct: 0,
          invest_post_return_pct: 0,
          target_mode: "final_asset",
          target_final_asset_twd: 2000000,
          final_asset_checkpoint: "life_expectancy",
          linked_funding_ids: ["f1"],
        }),
      ],
      retirementExternalAssets: [],
      retirementCashflowEvents: [],
    });
    const finalRes = await readRetirementSummary(makeDb(), "u1", NOW_MS);
    expect(finalRes.configured).toBe(true);
    if (finalRes.configured) {
      // 1,000,000 + 120,000 (age 36 accumulation) = 1,120,000 / 2,000,000 = 56%
      expect(finalRes.fire_target_twd).toBe(2000000);
      expect(finalRes.fire_progress_pct).toBe(56);
    }
  });
});

describe("readNetWorthHistory", () => {
  it("validates limit bounds and slices latest ascending snapshots read-only", async () => {
    expect(parseNetWorthLimit(undefined)).toBe(12);
    expect(parseNetWorthLimit(1)).toBe(1);
    expect(parseNetWorthLimit(24)).toBe(24);
    expect(parseNetWorthLimit(0)).toBeNull();
    expect(parseNetWorthLimit(25)).toBeNull();
    expect(parseNetWorthLimit(3.5)).toBeNull();
    expect(parseNetWorthLimit("abc")).toBeNull();

    mocks.listNetWorthSnapshots.mockResolvedValue([
      {
        year_month: "2026-09",
        tanks_twd: 100,
        portfolio_twd: 50,
        shared_books_twd: 0,
        loans_twd: 0,
        total_twd: 150,
        net_after_loans_twd: 150,
        source: "manual",
        captured_at: 1,
      },
      {
        year_month: "2026-10",
        tanks_twd: 200,
        portfolio_twd: 100,
        shared_books_twd: 0,
        loans_twd: 50,
        total_twd: 300,
        net_after_loans_twd: 250,
        source: "auto",
        captured_at: 2,
      },
      {
        year_month: "2026-11",
        tanks_twd: 250,
        portfolio_twd: 150,
        shared_books_twd: 0,
        loans_twd: 40,
        total_twd: 400,
        net_after_loans_twd: 360,
        source: "auto",
        captured_at: 3,
      },
    ]);

    const out = await readNetWorthHistory(
      makeDb(),
      "u1",
      2,
      Date.parse("2026-12-20T04:00:00Z"),
    );
    expect(out.read_only).toBe(true);
    expect(out.current_month).toBe("2026-12");
    expect(out.total_snapshot_count).toBe(3);
    expect(out.returned_count).toBe(2);
    expect(out.has_loans).toBe(true);
    expect(out.snapshots.map((s) => s.year_month)).toEqual([
      "2026-10",
      "2026-11",
    ]);
  });
});

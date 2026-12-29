/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  bareRequest,
  callOnRequest,
  cookieFromSetCookie,
  disposeWorkersTestPlatform,
  jsonRequest,
  readJson,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../test/harness";
import { onRequestPost as register } from "./auth/register";
import { onRequestGet as bankBillPaymentsGet } from "./bank-bill-payments";
import { onRequestGet as instrumentsGet } from "./instruments";
import { onRequestGet as loansGet } from "./loans";
import { onRequestGet as positionsGet } from "./positions";
import { onRequestGet as retirementGet } from "./retirement";
import { onRequestGet as schedulesGet } from "./schedules";
import { onRequestPost as syncPost } from "./sync";

async function registerUser(env: WorkersTestEnv, email: string) {
  const res = await callOnRequest(
    register,
    jsonRequest("http://localhost/api/auth/register", "POST", {
      email,
      password: "password123",
      nickname: "Domain",
    }),
    env,
  );
  expect(res.status).toBe(200);
  const cookie = cookieFromSetCookie(res.headers.get("Set-Cookie"));
  if (!cookie) throw new Error("expected Set-Cookie");
  return { cookie };
}

function personalChanges(
  env: WorkersTestEnv,
  cookie: string,
  changes: unknown,
) {
  return callOnRequest(
    syncPost,
    jsonRequest(
      "http://localhost/api/sync?scope=personal",
      "POST",
      { changes },
      cookie,
    ),
    env,
  );
}

const NOW = 1758700000000;

function seedFor(name: string) {
  return {
    instruments: [
      {
        id: `inst_${name}`,
        symbol: "0050",
        name: `標的 ${name}`,
        currency: "TWD",
        asset_class: "etf",
        last_price: 100,
        last_price_at: NOW,
        updated_at: NOW,
        is_deleted: 0,
      },
      {
        id: `inst_${name}_gone`,
        symbol: "OLD",
        name: `舊標的 ${name}`,
        currency: "TWD",
        asset_class: "stock",
        last_price: 0,
        last_price_at: NOW,
        updated_at: NOW,
        is_deleted: 1,
      },
    ],
    positions: [
      {
        id: `pos_${name}`,
        instrument_id: `inst_${name}`,
        quantity: 10,
        cost_basis: 1000,
        updated_at: NOW,
        is_deleted: 0,
      },
    ],
    loans: [
      {
        id: `loan_${name}`,
        name: `貸款 ${name}`,
        kind: "mortgage",
        currency: "TWD",
        original_principal: 1000000,
        balance: 900000,
        payment_amount: 8000,
        term_months: 240,
        payment_day: 5,
        debit_funding_id: `fl_${name}`,
        interest_category_id: `cat_int_${name}`,
        principal_category_id: `cat_prin_${name}`,
        fee_category_id: null,
        start_date: "2024-01-01",
        end_date: "2044-01-01",
        grace_end_date: null,
        debit_from_date: "2026-01-01",
        status: "open",
        note: null,
        updated_at: NOW,
        is_deleted: 0,
      },
    ],
    loanRatePeriods: [
      {
        id: `lrp_${name}`,
        loan_id: `loan_${name}`,
        effective_from: "2024-01-01",
        annual_rate_pct: 2.15,
        updated_at: NOW,
        is_deleted: 0,
      },
    ],
    schedules: [
      {
        id: `sched_${name}`,
        name: `排程 ${name}`,
        kind: "cash",
        amount: 5000,
        category_id: `cat_${name}`,
        source_funding_id: `fl_${name}`,
        dest_funding_id: null,
        currency: "TWD",
        frequency: "monthly",
        interval: 1,
        interval_years: 0,
        interval_months: 0,
        interval_weeks: 0,
        interval_days: 0,
        day_of_month: 1,
        weekday: null,
        month_of_year: null,
        start_date: "2026-01-01",
        end_date: null,
        timezone: "Asia/Taipei",
        instrument_id: null,
        rule_model: "v2",
        is_paused: 0,
        legacy_status: null,
        updated_at: NOW,
        is_deleted: 0,
      },
    ],
    bankBillPayments: [
      {
        id: `bbp_${name}`,
        bank_id: `bank_${name}`,
        bill_year_month: "2026-08",
        amount: 3200,
        currency: "TWD",
        debit_funding_id: `fl_${name}`,
        paid_at: NOW,
        note: "八月帳單",
        updated_at: NOW,
        is_deleted: 0,
      },
    ],
    retirementPlans: [
      {
        id: "default",
        birth_year: 1990,
        target_retirement_age: 60,
        life_expectancy_age: 90,
        pre_retire_monthly_contribution: 15000,
        post_retire_monthly_expense: 45000,
        inflation_rate_pct: 2.0,
        cash_return_pct: 1.5,
        invest_pre_return_pct: 6.5,
        invest_post_return_pct: 4.5,
        display_mode: "real",
        target_mode: "passive_income",
        swr_pct: 3.5,
        deduct_pensions_from_target: true,
        target_monthly_passive_income_twd: 85000,
        target_final_asset_twd: 15000000,
        final_asset_checkpoint: "retirement_age",
        linked_funding_ids: [`fl_${name}`],
        linked_instrument_ids: [`inst_${name}`],
        linked_book_ids: [],
        labor_insurance: { enabled: true, accumulatedYears: 10 },
        labor_pension: { enabled: true, currentBalance: 300000 },
        national_pension: { enabled: false, accumulatedYears: 0 },
        updated_at: NOW,
        is_deleted: 0,
      },
    ],
    retirementExternalAssets: [
      {
        id: `ret_ext_${name}`,
        name: `儲蓄險 ${name}`,
        category: "insurance",
        current_value_twd: 600000,
        expected_return_pct: 2.5,
        note: "六年期",
        updated_at: NOW,
        is_deleted: 0,
      },
      {
        id: `ret_ext_${name}_gone`,
        name: `已刪保單 ${name}`,
        category: "other",
        current_value_twd: 0,
        expected_return_pct: 0,
        note: null,
        updated_at: NOW,
        is_deleted: 1,
      },
    ],
    retirementCashflowEvents: [
      {
        id: `ret_evt_${name}`,
        name: `教育金 ${name}`,
        category: "education",
        direction: "outflow",
        frequency: "monthly",
        amount_twd: 15000,
        start_age: 40,
        end_age: 48,
        adjust_for_inflation: false,
        updated_at: NOW,
        is_deleted: 0,
      },
    ],
  };
}

describe("personal domain read routes", () => {
  let env: WorkersTestEnv;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  }, 60_000);

  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
  });

  it("rejects every route without a session", async () => {
    const routes = [
      [instrumentsGet, "http://localhost/api/instruments"],
      [positionsGet, "http://localhost/api/positions"],
      [loansGet, "http://localhost/api/loans"],
      [schedulesGet, "http://localhost/api/schedules"],
      [bankBillPaymentsGet, "http://localhost/api/bank-bill-payments"],
      [retirementGet, "http://localhost/api/retirement"],
    ] as const;

    for (const [handler, url] of routes) {
      const res = await callOnRequest(handler, bareRequest(url), env);
      expect(res.status).toBe(401);
    }
  });

  it("returns sync-shaped envelopes including soft-deleted rows", async () => {
    const u1 = await registerUser(env, "domain-u1@example.com");
    expect((await personalChanges(env, u1.cookie, seedFor("u1"))).status).toBe(
      200,
    );

    const instrumentsRes = await callOnRequest(
      instrumentsGet,
      bareRequest("http://localhost/api/instruments", "GET", u1.cookie),
      env,
    );
    expect(instrumentsRes.status).toBe(200);
    const instrumentsBody = await readJson<{
      instruments: Array<{
        id: string;
        symbol: string;
        is_deleted: number;
        user_id?: string;
      }>;
    }>(instrumentsRes);
    expect(Object.keys(instrumentsBody)).toEqual(["instruments"]);
    const activeInst = instrumentsBody.instruments.find(
      (i) => i.id === "inst_u1",
    );
    expect(activeInst).toMatchObject({
      id: "inst_u1",
      symbol: "0050",
      is_deleted: 0,
    });
    expect(activeInst).not.toHaveProperty("user_id");
    expect(
      instrumentsBody.instruments.find((i) => i.id === "inst_u1_gone")
        ?.is_deleted,
    ).toBe(1);

    const positionsRes = await callOnRequest(
      positionsGet,
      bareRequest("http://localhost/api/positions", "GET", u1.cookie),
      env,
    );
    const positionsBody = await readJson<{
      positions: Array<{ id: string; instrument_id: string }>;
    }>(positionsRes);
    expect(Object.keys(positionsBody)).toEqual(["positions"]);
    expect(positionsBody.positions[0]).toMatchObject({
      id: "pos_u1",
      instrument_id: "inst_u1",
    });

    const loansRes = await callOnRequest(
      loansGet,
      bareRequest("http://localhost/api/loans", "GET", u1.cookie),
      env,
    );
    const loansBody = await readJson<{
      loans: Array<{ id: string }>;
      loanRatePeriods: Array<{ id: string; loan_id: string }>;
    }>(loansRes);
    expect(Object.keys(loansBody).sort()).toEqual(["loanRatePeriods", "loans"]);
    expect(loansBody.loans.map((l) => l.id)).toContain("loan_u1");
    expect(loansBody.loanRatePeriods.map((p) => p.id)).toContain("lrp_u1");

    const schedulesRes = await callOnRequest(
      schedulesGet,
      bareRequest("http://localhost/api/schedules", "GET", u1.cookie),
      env,
    );
    const schedulesBody = await readJson<{
      schedules: Array<{ id: string; name: string; rule_model: string }>;
    }>(schedulesRes);
    expect(Object.keys(schedulesBody)).toEqual(["schedules"]);
    expect(schedulesBody.schedules[0]).toMatchObject({
      id: "sched_u1",
      name: "排程 u1",
      rule_model: "v2",
    });

    const billRes = await callOnRequest(
      bankBillPaymentsGet,
      bareRequest("http://localhost/api/bank-bill-payments", "GET", u1.cookie),
      env,
    );
    const billBody = await readJson<{
      bankBillPayments: Array<{
        id: string;
        amount: number;
        currency: string;
        note?: string;
        user_id?: string;
      }>;
    }>(billRes);
    expect(Object.keys(billBody)).toEqual(["bankBillPayments"]);
    expect(billBody.bankBillPayments[0]).toMatchObject({
      id: "bbp_u1",
      amount: 3200,
      currency: "TWD",
      note: "八月帳單",
    });
    expect(billBody.bankBillPayments[0]).not.toHaveProperty("user_id");

    const retRes = await callOnRequest(
      retirementGet,
      bareRequest("http://localhost/api/retirement", "GET", u1.cookie),
      env,
    );
    expect(retRes.status).toBe(200);
    const retBody = await readJson<{
      retirementPlans: Array<{
        id: string;
        birth_year: number;
        linked_funding_ids: string[];
        labor_insurance: Record<string, unknown>;
        user_id?: string;
      }>;
      retirementExternalAssets: Array<{
        id: string;
        is_deleted: number;
        user_id?: string;
      }>;
      retirementCashflowEvents: Array<{
        id: string;
        adjust_for_inflation: boolean;
        user_id?: string;
      }>;
    }>(retRes);
    expect(Object.keys(retBody).sort()).toEqual([
      "retirementCashflowEvents",
      "retirementExternalAssets",
      "retirementPlans",
    ]);
    expect(retBody.retirementPlans[0]).toMatchObject({
      id: "default",
      birth_year: 1990,
      target_mode: "passive_income",
      swr_pct: 3.5,
      deduct_pensions_from_target: true,
      target_monthly_passive_income_twd: 85000,
      target_final_asset_twd: 15000000,
      final_asset_checkpoint: "retirement_age",
      linked_funding_ids: ["fl_u1"],
    });
    expect(retBody.retirementPlans[0]).not.toHaveProperty("user_id");
    expect(retBody.retirementExternalAssets.map((a) => a.id)).toEqual([
      "ret_ext_u1",
      "ret_ext_u1_gone",
    ]);
    expect(
      retBody.retirementExternalAssets.find((a) => a.id === "ret_ext_u1_gone")
        ?.is_deleted,
    ).toBe(1);
    expect(retBody.retirementExternalAssets[0]).not.toHaveProperty("user_id");
    expect(retBody.retirementCashflowEvents[0]).toMatchObject({
      id: "ret_evt_u1",
      adjust_for_inflation: false,
    });
    expect(retBody.retirementCashflowEvents[0]).not.toHaveProperty("user_id");
  });

  it("never leaks another user's domain rows", async () => {
    const u1 = await registerUser(env, "domain-iso-u1@example.com");
    const u2 = await registerUser(env, "domain-iso-u2@example.com");
    await personalChanges(env, u1.cookie, seedFor("u1"));
    await personalChanges(env, u2.cookie, seedFor("u2"));

    const instrumentsRes = await callOnRequest(
      instrumentsGet,
      bareRequest("http://localhost/api/instruments", "GET", u2.cookie),
      env,
    );
    const instruments = await readJson<{ instruments: Array<{ id: string }> }>(
      instrumentsRes,
    );
    expect(instruments.instruments.map((i) => i.id)).toContain("inst_u2");
    expect(instruments.instruments.map((i) => i.id)).not.toContain("inst_u1");

    const positionsRes = await callOnRequest(
      positionsGet,
      bareRequest("http://localhost/api/positions", "GET", u2.cookie),
      env,
    );
    const positions = await readJson<{ positions: Array<{ id: string }> }>(
      positionsRes,
    );
    expect(positions.positions.map((p) => p.id)).not.toContain("pos_u1");

    const loansRes = await callOnRequest(
      loansGet,
      bareRequest("http://localhost/api/loans", "GET", u2.cookie),
      env,
    );
    const loans = await readJson<{
      loans: Array<{ id: string }>;
      loanRatePeriods: Array<{ id: string }>;
    }>(loansRes);
    expect(loans.loans.map((l) => l.id)).not.toContain("loan_u1");
    expect(loans.loanRatePeriods.map((p) => p.id)).not.toContain("lrp_u1");

    const schedulesRes = await callOnRequest(
      schedulesGet,
      bareRequest("http://localhost/api/schedules", "GET", u2.cookie),
      env,
    );
    const schedules = await readJson<{ schedules: Array<{ id: string }> }>(
      schedulesRes,
    );
    expect(schedules.schedules.map((s) => s.id)).not.toContain("sched_u1");

    const billRes = await callOnRequest(
      bankBillPaymentsGet,
      bareRequest("http://localhost/api/bank-bill-payments", "GET", u2.cookie),
      env,
    );
    const bills = await readJson<{
      bankBillPayments: Array<{ id: string }>;
    }>(billRes);
    expect(bills.bankBillPayments.map((p) => p.id)).not.toContain("bbp_u1");

    const retRes = await callOnRequest(
      retirementGet,
      bareRequest("http://localhost/api/retirement", "GET", u2.cookie),
      env,
    );
    const ret = await readJson<{
      retirementExternalAssets: Array<{ id: string }>;
      retirementCashflowEvents: Array<{ id: string }>;
    }>(retRes);
    expect(ret.retirementExternalAssets.map((a) => a.id)).toContain(
      "ret_ext_u2",
    );
    expect(ret.retirementExternalAssets.map((a) => a.id)).not.toContain(
      "ret_ext_u1",
    );
    expect(ret.retirementCashflowEvents.map((e) => e.id)).not.toContain(
      "ret_evt_u1",
    );
  });
});

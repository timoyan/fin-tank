import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_STATE,
  mergePersistedState,
} from "@/shared/model/finance/persistMerge";
import { store, toTWD } from "@/shared/model/finance/store";
import {
  DEFAULT_TANK_TYPES,
  normalizeTankTypeId,
} from "@/shared/model/finance/tankTypes";
import type { SystemState, Transaction } from "@/shared/model/finance/types";

describe("Financial Calculation Store Tests", () => {
  beforeEach(() => {
    // 每次測試前重置為一個已知的乾淨測試狀態
    const testState: SystemState = {
      banks: [],
      fundingLocations: [
        {
          id: "checking_cathay",
          name: "國泰世華 活存",
          kind: "cash",
          bank_id: null,
          balance: 0,
          currency: "TWD",
          can_pay: 1,
          updated_at: 0,
          is_deleted: 0,
        },
        {
          id: "credit_fubon",
          name: "富邦 信用卡",
          kind: "credit_card",
          bank_id: null,
          balance: 0,
          currency: "TWD",
          can_pay: 1,
          updated_at: 0,
          is_deleted: 0,
        },
      ],
      tankTypes: DEFAULT_TANK_TYPES.map((d) => ({ ...d })),
      groups: [
        { id: "group_income", name: "薪資明細", updated_at: 0, is_deleted: 0 },
        { id: "group_expense", name: "固定支出", updated_at: 0, is_deleted: 0 },
      ],
      categories: [
        {
          id: "cat_salary",
          group_id: "group_income",
          name: "月薪",
          type: "income",
          updated_at: 0,
          is_deleted: 0,
        },
        {
          id: "cat_insurance",
          group_id: "group_income",
          name: "勞保",
          type: "expense",
          updated_at: 0,
          is_deleted: 0,
        },
        {
          id: "cat_phone",
          group_id: "group_expense",
          name: "手機",
          type: "expense",
          updated_at: 0,
          is_deleted: 0,
        },
        {
          id: "cat_fubon",
          group_id: "group_expense",
          name: "富邦",
          type: "expense",
          updated_at: 0,
          is_deleted: 0,
        },
        {
          id: "cat_fund",
          group_id: "group_expense",
          name: "0050 連結基金",
          type: "expense",
          updated_at: 0,
          is_deleted: 0,
        },
      ],
      transactions: [],
      schedules: [],
      instruments: [],
      positions: [],
      loans: [],
      loanRatePeriods: [],
      ledgers: [],
      ledgerCategories: [],
      ledgerCategoryTemplates: [],
      ledgerExpenses: [],
      ledgerMembers: [],
      ledgerParticipants: [],
      portfolioBooks: [],
      portfolioMembers: [],
      portfolioParticipants: [],
      portfolioCapitalEvents: [],
      rates: {
        rates: { TWD: 1.0, USD: 0.03, JPY: 4.5 },
        updated_at: Date.now(),
      },
      bankBillPayments: [],
      retirementPlans: [],
      retirementExternalAssets: [],
      retirementCashflowEvents: [],
      last_sync_time: 0,
    };
    store.importState(testState);
  });

  it("should convert currencies to TWD accurately using toTWD", () => {
    const rates = { TWD: 1.0, USD: 0.03 };
    expect(toTWD(100, "TWD", rates)).toBe(100);
    // 10 USD / 0.03 = 333.33 TWD
    expect(toTWD(10, "USD", rates)).toBe(333.33);
    // 鎖定匯率優先於全域 rates
    expect(toTWD(10, "USD", rates, 0.05)).toBe(200);
  });

  it("should calculate active balances with inflows and outflows", () => {
    // 1. 新增月薪收入 100,000 (國泰活存)
    const tx1: Transaction = {
      id: "tx-salary",
      date: "2025-01-05",
      category_id: "cat_salary",
      amount: 100000,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "一月薪資",
      currency: "TWD",
      exchange_rate: 1.0,
      updated_at: Date.now(),
      is_deleted: 0,
    };
    store.saveTransaction(tx1);

    // 2. 新增手機費支出 -600 (國泰活存)
    const tx2: Transaction = {
      id: "tx-phone",
      date: "2025-01-06",
      category_id: "cat_phone",
      amount: -600,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "手機費",
      currency: "TWD",
      exchange_rate: 1.0,
      updated_at: Date.now(),
      is_deleted: 0,
    };
    store.saveTransaction(tx2);

    const tanks = store.getTanksWithBalances();
    const cathay = tanks.find((t) => t.id === "checking_cathay");

    // 餘額應為 100000 - 600 = 99400
    expect(cathay?.balance).toBe(99400);
  });

  it("should update an existing transaction by id (correction)", () => {
    store.saveTransaction({
      id: "tx-fixable",
      date: "2025-01-10",
      category_id: "cat_phone",
      amount: -500,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "手機費錯帳",
      currency: "TWD",
      exchange_rate: 1.0,
      is_deleted: 0,
    });
    store.saveTransaction({
      id: "tx-fixable",
      date: "2025-01-11",
      category_id: "cat_phone",
      amount: -650,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "手機費更正",
      currency: "TWD",
      exchange_rate: 1.0,
      is_deleted: 0,
    });

    const txs = store
      .getState()
      .transactions.filter((t) => t.id === "tx-fixable" && t.is_deleted !== 1);
    expect(txs).toHaveLength(1);
    expect(txs[0].amount).toBe(-650);
    expect(txs[0].description).toBe("手機費更正");
    expect(txs[0].date).toBe("2025-01-11");

    const cathay = store
      .getTanksWithBalances()
      .find((t) => t.id === "checking_cathay");
    expect(cathay?.balance).toBe(-650);
  });

  it("should handle transfer transactions correctly", () => {
    store.saveTransaction({
      id: "tx-init",
      date: "2025-01-01",
      category_id: "cat_salary",
      amount: 20000,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "開戶儲值",
      currency: "TWD",
      exchange_rate: 1.0,
      is_deleted: 0,
    });

    store.transferBetweenTanks("checking_cathay", "credit_fubon", 5000, {
      date: "2025-01-10",
      description: "還卡",
      categoryId: "system-payoff",
      allowCreditCard: true,
    });

    const tanks = store.getTanksWithBalances();
    const cathay = tanks.find((t) => t.id === "checking_cathay");
    const fubon = tanks.find((t) => t.id === "credit_fubon");

    expect(cathay?.balance).toBe(15000);
    expect(fubon?.balance).toBe(5000);

    const projection = store.getMonthProjection("2025.01");
    expect(projection["cat_salary"]).toBe(20000);
    expect(projection["system-payoff"]).toBeUndefined();
  });

  it("should buy and mark portfolio positions with unrealized pnl", () => {
    store.saveTransaction({
      id: "tx-init-cash",
      date: "2025-01-01",
      category_id: "cat_salary",
      amount: 100000,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "存款",
      currency: "TWD",
      exchange_rate: 1.0,
      is_deleted: 0,
    });

    store.upsertInstrument({
      id: "inst_0050",
      symbol: "0050",
      name: "元大台灣50",
      currency: "TWD",
      asset_class: "etf",
      last_price: 100,
      last_price_at: Date.now(),
      updated_at: Date.now(),
      is_deleted: 0,
    });

    store.buyPosition({
      instrumentId: "inst_0050",
      cashTankId: "checking_cathay",
      quantity: 10,
      amount: 1000,
      date: "2025-01-10",
    });
    store.buyPosition({
      instrumentId: "inst_0050",
      cashTankId: "checking_cathay",
      quantity: 10,
      amount: 1200,
      date: "2025-02-10",
    });

    const state = store.getState();
    const pos = state.positions.find((p) => p.instrument_id === "inst_0050");
    expect(pos?.quantity).toBe(20);
    expect(pos?.cost_basis).toBe(2200);

    store.setInstrumentPrice("inst_0050", 150);
    const after = store.getState();
    const inst = after.instruments.find((i) => i.id === "inst_0050");
    expect(inst?.last_price).toBe(150);

    const cathay = store
      .getTanksWithBalances()
      .find((t) => t.id === "checking_cathay");
    expect(cathay?.balance).toBe(97800);

    const proj = store.getMonthProjection("2025.01");
    expect(proj["system-buy"]).toBeUndefined();
    expect(proj["cat_salary"]).toBe(100000);
  });

  it("should payoff credit card and reduce liability balance", () => {
    // 1. 刷卡富邦信用卡 8,000 (信用卡刷卡餘額在資料庫中為負債，記為負值)
    store.saveTransaction({
      id: "tx-swipe",
      date: "2025-01-10",
      category_id: "cat_fubon",
      amount: -8000,
      source_funding_id: "credit_fubon",
      dest_funding_id: null,
      description: "刷卡消費",
      currency: "TWD",
      exchange_rate: 1.0,
      is_deleted: 0,
    });

    // 2. 存入 10,000 活存
    store.saveTransaction({
      id: "tx-deposit",
      date: "2025-01-01",
      category_id: "cat_salary",
      amount: 10000,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "存款",
      currency: "TWD",
      exchange_rate: 1.0,
      is_deleted: 0,
    });

    let tanks = store.getTanksWithBalances();
    let fubon = tanks.find((t) => t.id === "credit_fubon");
    expect(fubon?.balance).toBe(-8000); // 目前欠款 8000

    // 3. 一鍵結清信用卡
    store.payoffCreditCard("checking_cathay", "credit_fubon", 8000);

    tanks = store.getTanksWithBalances();
    fubon = tanks.find((t) => t.id === "credit_fubon");
    const cathay = tanks.find((t) => t.id === "checking_cathay");

    expect(fubon?.balance).toBe(0); // 卡債歸零
    expect(cathay?.balance).toBe(2000); // 10000 - 8000
  });

  it("should project month summaries correctly in getMonthProjection", () => {
    // 新增兩筆一月交易，一筆二月交易
    store.saveTransaction({
      id: "tx-m1-1",
      date: "2025-01-05",
      category_id: "cat_phone",
      amount: -600,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "一月手機費",
      currency: "TWD",
      exchange_rate: 1.0,
      is_deleted: 0,
    });
    store.saveTransaction({
      id: "tx-m1-2",
      date: "2025-01-20",
      category_id: "cat_phone",
      amount: -400,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "一月加值",
      currency: "TWD",
      exchange_rate: 1.0,
      is_deleted: 0,
    });
    store.saveTransaction({
      id: "tx-m2",
      date: "2025-02-05",
      category_id: "cat_phone",
      amount: -500,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "二月手機費",
      currency: "TWD",
      exchange_rate: 1.0,
      is_deleted: 0,
    });

    const m1Projection = store.getMonthProjection("2025.01");
    const m2Projection = store.getMonthProjection("2025.02");

    expect(m1Projection["cat_phone"]).toBe(-1000); // -600 + -400
    expect(m2Projection["cat_phone"]).toBe(-500);
  });

  it("should exclude payoff transfers from month projection", () => {
    store.saveTransaction({
      id: "tx-swipe",
      date: "2025-01-10",
      category_id: "cat_fubon",
      amount: -3000,
      source_funding_id: "credit_fubon",
      dest_funding_id: null,
      description: "刷卡",
      currency: "TWD",
      exchange_rate: 1.0,
      is_deleted: 0,
    });
    store.saveTransaction({
      id: "tx-deposit",
      date: "2025-01-01",
      category_id: "cat_salary",
      amount: 10000,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "存款",
      currency: "TWD",
      exchange_rate: 1.0,
      is_deleted: 0,
    });
    store.payoffCreditCard("checking_cathay", "credit_fubon", 3000);

    const tanks = store.getTanksWithBalances();
    expect(tanks.find((t) => t.id === "credit_fubon")?.balance).toBe(0);
    const proj = store.getMonthProjection("2025.01");
    // 刷卡費用仍在；結清轉帳不進投影
    expect(proj["cat_fubon"]).toBe(-3000);
    expect(proj["system-payoff"]).toBeUndefined();
  });

  it("payCreditCardBill splits transfer and expense without double-counting", () => {
    store.saveTransaction({
      id: "tx-swipe",
      date: "2025-01-10",
      category_id: "cat_fubon",
      amount: -7000,
      source_funding_id: "credit_fubon",
      dest_funding_id: null,
      description: "已記刷卡",
      currency: "TWD",
      exchange_rate: 1.0,
      is_deleted: 0,
    });
    store.saveTransaction({
      id: "tx-deposit",
      date: "2025-01-01",
      category_id: "cat_salary",
      amount: 20000,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "存款",
      currency: "TWD",
      exchange_rate: 1.0,
      is_deleted: 0,
    });

    const err = store.payCreditCardBill({
      sourceTankId: "checking_cathay",
      cardTankId: "credit_fubon",
      billAmount: 10_000,
      expenseCategoryId: "cat_phone",
      date: "2025-01-25",
    });
    expect(err).toBeNull();

    const tanks = store.getTanksWithBalances();
    expect(tanks.find((t) => t.id === "credit_fubon")?.balance).toBe(0);
    expect(tanks.find((t) => t.id === "checking_cathay")?.balance).toBe(10_000);

    const proj = store.getMonthProjection("2025.01");
    expect(proj["cat_fubon"]).toBe(-7000);
    expect(proj["cat_phone"]).toBe(-3000);
    expect(proj["system-payoff"]).toBeUndefined();
  });

  it("payCreditCardBill with matching debt is transfer-only", () => {
    store.saveTransaction({
      id: "tx-swipe",
      date: "2025-01-10",
      category_id: "cat_fubon",
      amount: -10000,
      source_funding_id: "credit_fubon",
      dest_funding_id: null,
      description: "刷卡",
      currency: "TWD",
      exchange_rate: 1.0,
      is_deleted: 0,
    });
    store.saveTransaction({
      id: "tx-deposit",
      date: "2025-01-01",
      category_id: "cat_salary",
      amount: 15000,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "存款",
      currency: "TWD",
      exchange_rate: 1.0,
      is_deleted: 0,
    });

    expect(
      store.payCreditCardBill({
        sourceTankId: "checking_cathay",
        cardTankId: "credit_fubon",
        billAmount: 10_000,
        date: "2025-01-25",
      }),
    ).toBeNull();

    const tanks = store.getTanksWithBalances();
    expect(tanks.find((t) => t.id === "credit_fubon")?.balance).toBe(0);
    expect(tanks.find((t) => t.id === "checking_cathay")?.balance).toBe(5_000);
    const proj = store.getMonthProjection("2025.01");
    expect(proj["cat_phone"]).toBeUndefined();
    expect(proj["cat_fubon"]).toBe(-10000);
  });

  it("payCreditCardBill with zero card debt is expense-only", () => {
    store.saveTransaction({
      id: "tx-deposit",
      date: "2025-01-01",
      category_id: "cat_salary",
      amount: 10000,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "存款",
      currency: "TWD",
      exchange_rate: 1.0,
      is_deleted: 0,
    });

    expect(
      store.payCreditCardBill({
        sourceTankId: "checking_cathay",
        cardTankId: "credit_fubon",
        billAmount: 5_000,
        expenseCategoryId: "cat_phone",
        date: "2025-01-25",
      }),
    ).toBeNull();

    const tanks = store.getTanksWithBalances();
    expect(tanks.find((t) => t.id === "credit_fubon")?.balance).toBe(0);
    expect(tanks.find((t) => t.id === "checking_cathay")?.balance).toBe(5_000);
    expect(store.getMonthProjection("2025.01")["cat_phone"]).toBe(-5000);
  });
});

describe("Dynamic tank type CRUD", () => {
  beforeEach(() => {
    const testState: SystemState = {
      banks: [],
      fundingLocations: [
        {
          id: "checking_cathay",
          name: "國泰世華 活存",
          kind: "cash",
          bank_id: null,
          balance: 0,
          currency: "TWD",
          can_pay: 1,
          updated_at: 0,
          is_deleted: 0,
        },
      ],
      tankTypes: DEFAULT_TANK_TYPES.map((d) => ({ ...d })),
      groups: [],
      categories: [],
      transactions: [],
      schedules: [],
      instruments: [],
      positions: [],
      loans: [],
      loanRatePeriods: [],
      ledgers: [],
      ledgerCategories: [],
      ledgerCategoryTemplates: [],
      ledgerExpenses: [],
      ledgerMembers: [],
      ledgerParticipants: [],
      portfolioBooks: [],
      portfolioMembers: [],
      portfolioParticipants: [],
      portfolioCapitalEvents: [],
      rates: { rates: { TWD: 1 }, updated_at: 0 },
      bankBillPayments: [],
      retirementPlans: [],
      retirementExternalAssets: [],
      retirementCashflowEvents: [],
      last_sync_time: 0,
    };
    store.importState(testState);
  });

  it("seeds default cash and credit_card types", () => {
    const types = store.getState().tankTypes;
    expect(types.find((t) => t.id === "cash")?.classification).toBe("asset");
    expect(types.find((t) => t.id === "credit_card")?.can_payoff).toBe(1);
    expect(types.find((t) => t.id === "cash")?.can_use_for_investment).toBe(1);
  });

  it("creates and updates a custom tank type", () => {
    expect(
      store.addTankType({
        id: "savings",
        name: "儲蓄水箱",
        classification: "asset",
        can_payoff: 0,
        can_use_for_investment: 1,
      }),
    ).toBeNull();
    expect(store.getState().tankTypes.some((t) => t.id === "savings")).toBe(
      true,
    );

    expect(
      store.updateTankType("savings", { name: "定期儲蓄", can_payoff: 0 }),
    ).toBeNull();
    expect(
      store.getState().tankTypes.find((t) => t.id === "savings")?.name,
    ).toBe("定期儲蓄");
  });

  it("blocks deleting a type still used by tanks", () => {
    const err = store.deleteTankType("cash");
    expect(err).toMatch(/仍有/);
    expect(
      store.getState().tankTypes.find((t) => t.id === "cash")?.is_deleted,
    ).toBe(0);
  });

  it("allows deleting unused types and rejects unknown tank type on update", () => {
    expect(
      store.addTankType({
        id: "loan",
        name: "貸款",
        classification: "liability",
        can_payoff: 1,
        can_use_for_investment: 0,
      }),
    ).toBeNull();
    expect(store.deleteTankType("loan")).toBeNull();
    expect(
      store.getState().tankTypes.find((t) => t.id === "loan")?.is_deleted,
    ).toBe(1);

    expect(store.updateTank("checking_cathay", { type: "nope" })).toMatch(
      /不存在/,
    );
  });

  it("loads fundingLocations from persist and drops legacy tanks key", () => {
    expect(normalizeTankTypeId("asset")).toBe("cash");
    expect(normalizeTankTypeId("liability")).toBe("credit_card");

    const merged = mergePersistedState(
      {
        tanks: [
          {
            id: "ghost",
            name: "不應保留",
            type: "cash",
            balance: 0,
            currency: "TWD",
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        fundingLocations: [
          {
            id: "t1",
            name: "活存",
            kind: "cash",
            bank_id: null,
            currency: "TWD",
            balance: 0,
            can_pay: 1,
            updated_at: 1,
            is_deleted: 0,
          },
          {
            id: "t2",
            name: "卡",
            kind: "credit_card",
            bank_id: null,
            currency: "TWD",
            balance: 0,
            can_pay: 1,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        transactions: [],
        schedules: [],
        rates: { rates: { TWD: 1 }, updated_at: 0 },
        bankBillPayments: [],
        last_sync_time: 0,
      },
      DEFAULT_STATE,
    );

    expect(merged.fundingLocations.find((f) => f.id === "t1")?.kind).toBe(
      "cash",
    );
    expect(merged.fundingLocations.find((f) => f.id === "t2")?.kind).toBe(
      "credit_card",
    );
    expect(merged.fundingLocations.some((f) => f.id === "ghost")).toBe(false);
    expect("tanks" in merged).toBe(false);
    expect(merged.tankTypes.some((t) => t.id === "cash")).toBe(true);
    expect(merged.tankTypes.some((t) => t.id === "credit_card")).toBe(true);
  });
});

describe("Fund NAV data-source link actions", () => {
  beforeEach(() => {
    const now = Date.now();
    store.importState({
      ...DEFAULT_STATE,
      instruments: [
        {
          id: "inst_fund",
          symbol: "ESI069",
          name: "瀚亞高科技",
          currency: "TWD",
          asset_class: "fund",
          last_price: 100,
          last_price_at: now,
          updated_at: now,
          is_deleted: 0,
        },
        {
          id: "inst_stock",
          symbol: "2330",
          name: "台積電",
          currency: "TWD",
          asset_class: "stock",
          last_price: 600,
          last_price_at: now,
          updated_at: now,
          is_deleted: 0,
        },
      ],
    });
  });

  it("links a fund instrument with a valid sitca_fund or tdcc_fund code", () => {
    const err = store.linkInstrumentDataSource(
      "inst_fund",
      "sitca_fund",
      "DIOB2",
    );
    expect(err).toBeNull();
    let inst = store.getState().instruments.find((i) => i.id === "inst_fund");
    expect(inst?.data_source_provider).toBe("sitca_fund");
    expect(inst?.data_source_code).toBe("DIOB2");

    const errTdcc = store.linkInstrumentDataSource(
      "inst_fund",
      "tdcc_fund",
      "lu0096353940",
    );
    expect(errTdcc).toBeNull();
    inst = store.getState().instruments.find((i) => i.id === "inst_fund");
    expect(inst?.data_source_provider).toBe("tdcc_fund");
    expect(inst?.data_source_code).toBe("LU0096353940");
  });

  it("rejects mismatched provider on a TWD stock and allows tw_stock", () => {
    const mismatchErr = store.linkInstrumentDataSource(
      "inst_stock",
      "sitca_fund",
      "DIOB2",
    );
    expect(mismatchErr).toMatch(/不支援/);

    const okErr = store.linkInstrumentDataSource(
      "inst_stock",
      "tw_stock",
      "2330.TW",
    );
    expect(okErr).toBeNull();
    const inst = store
      .getState()
      .instruments.find((i) => i.id === "inst_stock");
    expect(inst?.data_source_provider).toBe("tw_stock");
    expect(inst?.data_source_code).toBe("2330");
  });

  it("allows us_stock on a USD stock and rejects invalid ticker format", () => {
    store.upsertInstrument({
      id: "inst_us_stock",
      symbol: "BRK-B",
      name: "Berkshire Hathaway",
      currency: "USD",
      asset_class: "stock",
      last_price: 450,
      last_price_at: 1,
      updated_at: 1,
      is_deleted: 0,
    });
    const badProvider = store.linkInstrumentDataSource(
      "inst_us_stock",
      "tw_stock",
      "2330",
    );
    expect(badProvider).toMatch(/不支援/);

    const badCode = store.linkInstrumentDataSource(
      "inst_us_stock",
      "us_stock",
      "0050",
    );
    expect(badCode).toMatch(/美股／ETF 代號格式錯誤/);

    const okErr = store.linkInstrumentDataSource(
      "inst_us_stock",
      "us_stock",
      "brk-b.us",
    );
    expect(okErr).toBeNull();
    const inst = store
      .getState()
      .instruments.find((i) => i.id === "inst_us_stock");
    expect(inst?.data_source_provider).toBe("us_stock");
    expect(inst?.data_source_code).toBe("BRK.B");
  });

  it("rejects an invalid official fund code format or legacy fundrich", () => {
    const err = store.linkInstrumentDataSource("inst_fund", "sitca_fund", "ab");
    expect(err).toMatch(/格式/);
    const legacyErr = store.linkInstrumentDataSource(
      "inst_fund",
      "fundrich",
      "ESI069",
    );
    expect(legacyErr).toMatch(/不支援/);
    const inst = store.getState().instruments.find((i) => i.id === "inst_fund");
    expect(inst?.data_source_provider).toBeFalsy();
  });

  it("unlink clears data-source fields but preserves last_price", () => {
    store.linkInstrumentDataSource("inst_fund", "sitca_fund", "DIOB2");
    store.setInstrumentPrice("inst_fund", 153.83, "2026-08-06");
    store.unlinkInstrumentDataSource("inst_fund");
    const inst = store.getState().instruments.find((i) => i.id === "inst_fund");
    expect(inst?.data_source_provider).toBeNull();
    expect(inst?.data_source_code).toBeNull();
    expect(inst?.last_synced_nav_date).toBeNull();
    expect(inst?.last_price).toBe(153.83);
  });

  it("setInstrumentPrice with the sync-date arg updates last_synced_nav_date; the two-arg manual form leaves it unchanged", () => {
    store.setInstrumentPrice("inst_fund", 150, "2026-08-05");
    expect(
      store.getState().instruments.find((i) => i.id === "inst_fund")
        ?.last_synced_nav_date,
    ).toBe("2026-08-05");

    // manual two-arg call (no syncedNavDate) leaves the previous value unchanged
    store.setInstrumentPrice("inst_fund", 160);
    expect(
      store.getState().instruments.find((i) => i.id === "inst_fund")
        ?.last_synced_nav_date,
    ).toBe("2026-08-05");
    expect(
      store.getState().instruments.find((i) => i.id === "inst_fund")
        ?.last_price,
    ).toBe(160);
  });

  it("setInstrumentPrice is a no-op when price and nav date are unchanged", () => {
    store.setInstrumentPrice("inst_fund", 150, "2026-08-05");
    const before = store
      .getState()
      .instruments.find((i) => i.id === "inst_fund");
    expect(before?.updated_at).toBeTruthy();
    const stamped = before?.updated_at ?? 0;

    store.setInstrumentPrice("inst_fund", 150, "2026-08-05");
    expect(
      store.getState().instruments.find((i) => i.id === "inst_fund")
        ?.updated_at,
    ).toBe(stamped);

    store.setInstrumentPrice("inst_fund", 150);
    expect(
      store.getState().instruments.find((i) => i.id === "inst_fund")
        ?.updated_at,
    ).toBe(stamped);
  });
});

describe("deleteInstrument action", () => {
  beforeEach(() => {
    store.importState({
      ...DEFAULT_STATE,
      instruments: [],
      positions: [],
    });
  });

  it("soft-deletes an unbought instrument and returns null", () => {
    store.upsertInstrument({
      id: "inst_unbought",
      symbol: "NVDA",
      name: "NVIDIA",
      currency: "USD",
      asset_class: "stock",
      last_price: 120,
      last_price_at: 1,
      updated_at: 1,
      is_deleted: 0,
    });

    const err = store.deleteInstrument("inst_unbought");
    expect(err).toBeNull();
    expect(
      store.getState().instruments.find((i) => i.id === "inst_unbought")
        ?.is_deleted,
    ).toBe(1);
  });

  it("refuses when a live position references the instrument (including via positionsGuard)", () => {
    store.upsertInstrument({
      id: "inst_held",
      symbol: "AAPL",
      name: "Apple",
      currency: "USD",
      asset_class: "stock",
      last_price: 200,
      last_price_at: 1,
      updated_at: 1,
      is_deleted: 0,
    });

    // Guard via cold-cache positionsGuard when store.positions has no row
    const err = store.deleteInstrument("inst_held", null, [
      {
        id: "pos_cold",
        instrument_id: "inst_held",
        quantity: 5,
        cost_basis: 1000,
        updated_at: 1,
        is_deleted: 0,
      },
    ]);
    expect(err).toBe("此標的已有持倉，無法刪除");
    expect(
      store.getState().instruments.find((i) => i.id === "inst_held")
        ?.is_deleted,
    ).toBe(0);
  });

  it("returns error for missing or already-deleted instrument without mutating", () => {
    expect(store.deleteInstrument("non_existent")).toBe("找不到此投資標的");
    expect(store.getState().instruments).toHaveLength(0);

    store.upsertInstrument({
      id: "inst_deleted",
      symbol: "AMD",
      name: "AMD",
      currency: "USD",
      asset_class: "stock",
      last_price: 150,
      last_price_at: 1,
      updated_at: 10,
      is_deleted: 1,
    });
    const before = store
      .getState()
      .instruments.find((i) => i.id === "inst_deleted")?.updated_at;

    expect(store.deleteInstrument("inst_deleted")).toBe("找不到此投資標的");
    expect(
      store.getState().instruments.find((i) => i.id === "inst_deleted")
        ?.updated_at,
    ).toBe(before);
  });

  it("deletes a cold-cache instrument via instrumentSeed", () => {
    const seed = {
      id: "inst_cold",
      symbol: "MSFT",
      name: "Microsoft",
      currency: "USD" as const,
      asset_class: "stock" as const,
      last_price: 400,
      last_price_at: 1,
      updated_at: 1,
      is_deleted: 0,
    };

    const err = store.deleteInstrument("inst_cold", seed);
    expect(err).toBeNull();
    expect(
      store.getState().instruments.find((i) => i.id === "inst_cold")
        ?.is_deleted,
    ).toBe(1);
  });

  it("allows deletion when a referencing position is soft-deleted", () => {
    store.upsertInstrument({
      id: "inst_soft_pos",
      symbol: "TSLA",
      name: "Tesla",
      currency: "USD",
      asset_class: "stock",
      last_price: 250,
      last_price_at: 1,
      updated_at: 1,
      is_deleted: 0,
    });

    const err = store.deleteInstrument("inst_soft_pos", null, [
      {
        id: "pos_deleted",
        instrument_id: "inst_soft_pos",
        quantity: 0,
        cost_basis: 0,
        updated_at: 2,
        is_deleted: 1,
      },
    ]);
    expect(err).toBeNull();
    expect(
      store.getState().instruments.find((i) => i.id === "inst_soft_pos")
        ?.is_deleted,
    ).toBe(1);
  });
});

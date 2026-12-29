import { beforeEach, describe, expect, it } from "vitest";
import { useFinanceStore } from "@/shared/model/finance/financeStore";
import { DEFAULT_TANK_TYPES } from "@/shared/model/finance/tankTypes";
import {
  type FundingLocation,
  normalizeRetirementCashflowEvent,
  type SystemState,
} from "@/shared/model/finance/types";

function fundingLoc(
  partial: Partial<FundingLocation> & Pick<FundingLocation, "id">,
): FundingLocation {
  return {
    name: partial.name ?? partial.id,
    kind: "cash",
    bank_id: null,
    currency: "TWD",
    balance: 0,
    can_pay: 1,
    updated_at: 10,
    is_deleted: 0,
    ...partial,
  };
}

function baseState(patch: Partial<SystemState> = {}): SystemState {
  return {
    banks: [],
    fundingLocations: [
      fundingLoc({
        id: "checking_cathay",
        name: "國泰世華 活存",
        kind: "cash",
      }),
    ],
    tankTypes: DEFAULT_TANK_TYPES.map((d) => ({ ...d })),
    groups: [],
    categories: [
      {
        id: "cat_div",
        group_id: "g1",
        name: "配息",
        type: "income",
        updated_at: 1,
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
      rates: { TWD: 1.0, USD: 0.03 },
      updated_at: Date.now(),
    },
    bankBillPayments: [],
    retirementPlans: [],
    retirementExternalAssets: [],
    retirementCashflowEvents: [],
    last_sync_time: 0,
    ...patch,
  };
}

describe("mergeServerData", () => {
  beforeEach(() => {
    useFinanceStore.getState().importState(baseState());
  });

  it("keeps newer local when server updated_at is older", () => {
    useFinanceStore.getState().importState(
      baseState({
        fundingLocations: [
          fundingLoc({
            id: "t1",
            name: "本地新",
            updated_at: 200,
          }),
        ],
      }),
    );

    useFinanceStore.getState().mergeServerData(
      {
        fundingLocations: [
          fundingLoc({
            id: "t1",
            name: "伺服器舊",
            updated_at: 100,
          }),
        ],
      },
      999,
    );

    expect(
      useFinanceStore.getState().fundingLocations.find((f) => f.id === "t1")
        ?.name,
    ).toBe("本地新");
    expect(useFinanceStore.getState().last_sync_time).toBe(999);
  });

  it("does not overwrite newer local bank or fundingLocation when server updated_at is 0 or omitted, and preserves updated_at 0 on insert", () => {
    useFinanceStore.getState().importState(
      baseState({
        banks: [
          {
            id: "b1",
            name: "本地新銀行",
            typical_statement_day: 10,
            updated_at: 1000,
            is_deleted: 0,
          },
        ],
        fundingLocations: [
          fundingLoc({
            id: "f1",
            name: "本地新帳戶",
            updated_at: 1000,
          }),
        ],
      }),
    );

    useFinanceStore.getState().mergeServerData(
      {
        banks: [
          {
            id: "b1",
            name: "伺服器零時間銀行",
            typical_statement_day: 25,
            updated_at: 0,
            is_deleted: 0,
          },
          {
            id: "b2",
            name: "伺服器新零時間銀行",
            typical_statement_day: "15",
            updated_at: 0,
            is_deleted: 0,
          },
        ],
        fundingLocations: [
          {
            id: "f1",
            name: "伺服器缺時間帳戶",
            kind: "cash",
            bank_id: null,
            currency: "TWD",
            balance: 500,
            can_pay: 1,
            is_deleted: 0,
          },
          {
            id: "f2",
            name: "伺服器新零時間帳戶",
            kind: "cash",
            bank_id: null,
            currency: "TWD",
            balance: 100,
            can_pay: 1,
            updated_at: 0,
            is_deleted: 0,
          },
        ],
      },
      1200,
    );

    const state = useFinanceStore.getState();
    const b1 = state.banks.find((b) => b.id === "b1");
    const b2 = state.banks.find((b) => b.id === "b2");
    const f1 = state.fundingLocations.find((f) => f.id === "f1");
    const f2 = state.fundingLocations.find((f) => f.id === "f2");

    expect(b1?.name).toBe("本地新銀行");
    expect(b1?.updated_at).toBe(1000);
    expect(b2?.name).toBe("伺服器新零時間銀行");
    expect(b2?.typical_statement_day).toBe(15);
    expect(b2?.updated_at).toBe(0);

    expect(f1?.name).toBe("本地新帳戶");
    expect(f1?.updated_at).toBe(1000);
    expect(f2?.name).toBe("伺服器新零時間帳戶");
    expect(f2?.updated_at).toBe(0);
  });

  it("takes newer server row and sets last_sync_time", () => {
    useFinanceStore.getState().importState(
      baseState({
        fundingLocations: [
          fundingLoc({
            id: "t1",
            name: "本地舊",
            updated_at: 50,
          }),
        ],
      }),
    );

    useFinanceStore.getState().mergeServerData(
      {
        fundingLocations: [
          fundingLoc({
            id: "t1",
            name: "伺服器新",
            updated_at: 150,
          }),
        ],
      },
      12345,
    );

    expect(
      useFinanceStore.getState().fundingLocations.find((f) => f.id === "t1")
        ?.name,
    ).toBe("伺服器新");
    expect(useFinanceStore.getState().last_sync_time).toBe(12345);
  });

  it("can merge without advancing last_sync_time (ledgers-only poll)", () => {
    useFinanceStore.getState().importState(baseState({ last_sync_time: 100 }));
    useFinanceStore.getState().mergeServerData(
      {
        ledgers: [
          {
            id: "L1",
            name: "共編",
            start_date: "2026-01-01",
            updated_at: 200,
            is_deleted: 0,
            status: "open",
          },
        ],
      },
      99999,
      { updateSyncTime: false },
    );
    expect(useFinanceStore.getState().last_sync_time).toBe(100);
    expect(
      useFinanceStore.getState().ledgers.find((l) => l.id === "L1")?.name,
    ).toBe("共編");
  });

  it("merges bankBillPayments by LWW", () => {
    useFinanceStore.getState().importState(
      baseState({
        bankBillPayments: [
          {
            id: "bp1",
            user_id: "u1",
            bank_id: "b1",
            bill_year_month: "2026-08",
            amount: 100,
            currency: "TWD",
            debit_funding_id: "f1",
            paid_at: 1,
            updated_at: 50,
            is_deleted: 0,
          },
        ],
      }),
    );

    useFinanceStore.getState().mergeServerData(
      {
        bankBillPayments: [
          {
            id: "bp1",
            user_id: "u1",
            bank_id: "b1",
            bill_year_month: "2026-08",
            amount: 250,
            currency: "TWD",
            debit_funding_id: "f1",
            paid_at: 2,
            updated_at: 150,
            is_deleted: 0,
          },
        ],
      },
      999,
    );

    const row = useFinanceStore
      .getState()
      .bankBillPayments.find((p) => p.id === "bp1");
    expect(row?.amount).toBe(250);
    expect(row?.paid_at).toBe(2);
  });

  it("maps trips* aliases into ledgers* and hydrates pay_splits", () => {
    useFinanceStore.getState().mergeServerData(
      {
        trips: [
          {
            id: "trip1",
            name: "舊旅行",
            start_date: "2026-01-01",
            status: "settled",
            user_id: "u1",
            updated_at: 10,
            is_deleted: 0,
          },
        ],
        tripCategories: [
          {
            id: "tc1",
            trip_id: "trip1",
            name: "餐飲",
            updated_at: 10,
            is_deleted: 0,
          },
        ],
        tripExpenses: [
          {
            id: "te1",
            trip_id: "trip1",
            date: "2026-01-02",
            category_id: "tc1",
            entry_type: "expense",
            amount_twd: 100,
            fee_twd: 0,
            payer_user_id: "u1",
            updated_at: 10,
            is_deleted: 0,
          },
        ],
        tripMembers: [
          {
            trip_id: "trip1",
            user_id: "u1",
            role: "owner",
            updated_at: 10,
          },
        ],
      },
      50,
    );

    const state = useFinanceStore.getState();
    expect(state.ledgers).toHaveLength(1);
    expect(state.ledgers[0].id).toBe("trip1");
    expect(state.ledgers[0].status).toBe("closed");
    expect(state.ledgers[0].owner_user_id).toBe("u1");
    expect(state.ledgerCategories[0].ledger_id).toBe("trip1");
    expect(state.ledgerExpenses[0].ledger_id).toBe("trip1");
    expect(state.ledgerExpenses[0].pay_splits.length).toBeGreaterThan(0);
    expect(state.ledgerMembers[0].ledger_id).toBe("trip1");
  });

  it("LWW ledgerMembers by ledger_id:user_id and normalizes funding kind", () => {
    useFinanceStore.getState().importState(
      baseState({
        ledgerMembers: [
          {
            ledger_id: "led1",
            user_id: "u1",
            role: "viewer",
            nickname: "old",
            updated_at: 10,
          },
        ],
        fundingLocations: [
          fundingLoc({
            id: "t_legacy",
            name: "舊資產",
            kind: "other",
            updated_at: 1,
          }),
        ],
      }),
    );

    useFinanceStore.getState().mergeServerData(
      {
        tripMembers: [
          {
            trip_id: "led1",
            user_id: "u1",
            role: "editor",
            nickname: "new",
            updated_at: 20,
          },
        ],
        fundingLocations: [
          fundingLoc({
            id: "t_legacy",
            name: "舊資產",
            kind: "cash",
            updated_at: 2,
          }),
        ],
      },
      30,
    );

    const member = useFinanceStore
      .getState()
      .ledgerMembers.find((m) => m.user_id === "u1");
    expect(member?.role).toBe("editor");
    expect(member?.nickname).toBe("new");
    expect(
      useFinanceStore
        .getState()
        .fundingLocations.find((f) => f.id === "t_legacy")?.kind,
    ).toBe("cash");
  });
});

describe("recordDividend and deleteTank", () => {
  beforeEach(() => {
    useFinanceStore.getState().importState(baseState());
  });

  function seedPosition() {
    const s = useFinanceStore.getState();
    s.upsertInstrument({
      id: "inst_1",
      symbol: "0050",
      name: "元大台灣50",
      currency: "TWD",
      asset_class: "etf",
      last_price: 100,
      last_price_at: Date.now(),
      updated_at: Date.now(),
      is_deleted: 0,
    });
    s.saveTransaction({
      id: "tx-cash",
      date: "2026-01-01",
      category_id: "cat_div",
      amount: 10000,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "存款",
      currency: "TWD",
      exchange_rate: 1,
      is_deleted: 0,
    });
    s.buyPosition({
      instrumentId: "inst_1",
      cashTankId: "checking_cathay",
      quantity: 10,
      amount: 1000,
      date: "2026-01-02",
    });
  }

  it("recordDividend cash-only appends kind dividend", () => {
    seedPosition();
    const posId = useFinanceStore.getState().positions[0].id;
    const before = useFinanceStore.getState().transactions.length;

    useFinanceStore.getState().recordDividend({
      positionId: posId,
      cashTankId: "checking_cathay",
      amount: 50,
      categoryId: "cat_div",
      date: "2026-01-10",
    });

    const txs = useFinanceStore.getState().transactions;
    expect(txs.length).toBe(before + 1);
    const div = txs.find((t) => t.kind === "dividend");
    expect(div?.amount).toBe(50);
    expect(div?.category_id).toBe("cat_div");
    expect(useFinanceStore.getState().positions[0].quantity).toBe(10);
  });

  it("recordDividend reinvest bumps qty/cost_basis and adds drip buy tx", () => {
    seedPosition();
    const posId = useFinanceStore.getState().positions[0].id;

    useFinanceStore.getState().recordDividend({
      positionId: posId,
      cashTankId: "checking_cathay",
      amount: 100,
      categoryId: "cat_div",
      reinvest: true,
      reinvestQuantity: 1,
      date: "2026-01-11",
    });

    const pos = useFinanceStore.getState().positions[0];
    expect(pos.quantity).toBe(11);
    expect(pos.cost_basis).toBe(1100);
    const txs = useFinanceStore.getState().transactions;
    expect(txs.some((t) => t.kind === "dividend")).toBe(true);
    expect(txs.some((t) => t.id.startsWith("drip-") && t.kind === "buy")).toBe(
      true,
    );
  });

  it("recordDividend no-ops on zero amount or missing/deleted position", () => {
    seedPosition();
    const before = useFinanceStore.getState().transactions.length;
    const posId = useFinanceStore.getState().positions[0].id;

    useFinanceStore.getState().recordDividend({
      positionId: posId,
      cashTankId: "checking_cathay",
      amount: 0,
      categoryId: "cat_div",
    });
    useFinanceStore.getState().recordDividend({
      positionId: "missing",
      cashTankId: "checking_cathay",
      amount: 10,
      categoryId: "cat_div",
    });

    useFinanceStore.setState({
      positions: useFinanceStore
        .getState()
        .positions.map((p) => (p.id === posId ? { ...p, is_deleted: 1 } : p)),
    });
    useFinanceStore.getState().recordDividend({
      positionId: posId,
      cashTankId: "checking_cathay",
      amount: 10,
      categoryId: "cat_div",
    });

    expect(useFinanceStore.getState().transactions.length).toBe(before);
  });

  it("recordDividend inherits USD currency, locks exchange_rate, trims description, and credits TWD tank", () => {
    useFinanceStore.getState().importState(
      baseState({
        rates: { rates: { TWD: 1, USD: 0.03125 }, updated_at: 1 },
        instruments: [
          {
            id: "inst_usd",
            symbol: "VOO",
            name: "Vanguard S&P 500",
            currency: "USD",
            asset_class: "etf",
            last_price: 500,
            last_price_at: 1,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        positions: [
          {
            id: "pos_usd",
            instrument_id: "inst_usd",
            quantity: 2,
            cost_basis: 1000,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      }),
    );

    useFinanceStore.getState().recordDividend({
      positionId: "pos_usd",
      cashTankId: "checking_cathay",
      amount: 10,
      categoryId: "cat_div",
      date: "2026-03-15",
      description: "  Q1 配息  ",
    });

    const div = useFinanceStore
      .getState()
      .transactions.find((t) => t.kind === "dividend");
    expect(div?.currency).toBe("USD");
    expect(div?.exchange_rate).toBe(0.03125);
    expect(div?.description).toBe("Q1 配息");
    // 10 / 0.03125 = 320 TWD
    expect(
      useFinanceStore
        .getState()
        .fundingLocations.find((f) => f.id === "checking_cathay")?.balance,
    ).toBe(320);
  });

  it("deletePositionDividend reverses cash dividend and keeps position unchanged", () => {
    seedPosition();
    const posId = useFinanceStore.getState().positions[0].id;
    useFinanceStore.getState().recordDividend({
      positionId: posId,
      cashTankId: "checking_cathay",
      amount: 150,
      categoryId: "cat_div",
      date: "2026-01-10",
    });
    const divId = useFinanceStore
      .getState()
      .transactions.find((t) => t.kind === "dividend")?.id;
    expect(divId).toBeTruthy();
    expect(
      useFinanceStore
        .getState()
        .fundingLocations.find((f) => f.id === "checking_cathay")?.balance,
    ).toBe(9150);

    const err = useFinanceStore
      .getState()
      .deletePositionDividend({ txId: divId as string });
    expect(err).toBeNull();
    const state = useFinanceStore.getState();
    expect(state.transactions.find((t) => t.id === divId)?.is_deleted).toBe(1);
    expect(
      state.fundingLocations.find((f) => f.id === "checking_cathay")?.balance,
    ).toBe(9000);
    expect(state.positions[0].quantity).toBe(10);
    expect(state.positions[0].cost_basis).toBe(1000);
  });

  it("deletePositionDividend deletes DRIP pair atomically and recomputes later realized pnl", () => {
    useFinanceStore.getState().importState(
      baseState({
        fundingLocations: [
          fundingLoc({
            id: "checking_cathay",
            name: "國泰世華 活存",
            kind: "cash",
            balance: 9000,
          }),
        ],
        instruments: [
          {
            id: "inst_1",
            symbol: "0050",
            name: "元大台灣50",
            currency: "TWD",
            asset_class: "etf",
            last_price: 100,
            last_price_at: 1,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        positions: [
          {
            id: "pos_1",
            instrument_id: "inst_1",
            quantity: 12,
            cost_basis: 1200,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        transactions: [
          {
            id: "buy-pos_1-1",
            date: "2026-01-01",
            category_id: "system-buy",
            amount: -1000,
            source_funding_id: "checking_cathay",
            dest_funding_id: null,
            description: "買入投資",
            currency: "TWD",
            exchange_rate: 1,
            updated_at: 1,
            is_deleted: 0,
            kind: "buy",
            position_id: "pos_1",
            quantity: 10,
          },
          {
            id: "div-pos_1-2",
            date: "2026-01-10",
            category_id: "cat_div",
            amount: 200,
            source_funding_id: "checking_cathay",
            dest_funding_id: null,
            description: "配息",
            currency: "TWD",
            exchange_rate: 1,
            updated_at: 2,
            is_deleted: 0,
            kind: "dividend",
            position_id: "pos_1",
            quantity: null,
          },
          {
            id: "drip-pos_1-2",
            date: "2026-01-10",
            category_id: "system-buy",
            amount: -200,
            source_funding_id: "checking_cathay",
            dest_funding_id: null,
            description: "配息再投資",
            currency: "TWD",
            exchange_rate: 1,
            updated_at: 2,
            is_deleted: 0,
            kind: "buy",
            position_id: "pos_1",
            quantity: 2,
          },
          {
            id: "sell-pos_1-3",
            date: "2026-01-20",
            category_id: "system-sell",
            amount: 600,
            source_funding_id: "checking_cathay",
            dest_funding_id: null,
            description: "賣出投資",
            currency: "TWD",
            exchange_rate: 1,
            updated_at: 3,
            is_deleted: 0,
            kind: "sell",
            position_id: "pos_1",
            quantity: 5,
          },
          {
            id: "realized-pos_1-3",
            date: "2026-01-20",
            category_id: "cat_div",
            amount: 100,
            source_funding_id: "checking_cathay",
            dest_funding_id: null,
            description: "已實現利益",
            currency: "TWD",
            exchange_rate: 1,
            updated_at: 3,
            is_deleted: 0,
            kind: "realized",
            position_id: "pos_1",
            quantity: 5,
          },
        ],
      }),
    );

    const err = useFinanceStore
      .getState()
      .deletePositionDividend({ txId: "div-pos_1-2" });
    expect(err).toBeNull();
    const state = useFinanceStore.getState();
    expect(
      state.transactions.find((t) => t.id === "div-pos_1-2")?.is_deleted,
    ).toBe(1);
    expect(
      state.transactions.find((t) => t.id === "drip-pos_1-2")?.is_deleted,
    ).toBe(1);
    // Remaining: buy 10 @ 1000, sell 5 @ 600 -> costReleased=500, realized=100, qty=5, cost_basis=500
    expect(state.positions[0].quantity).toBe(5);
    expect(state.positions[0].cost_basis).toBe(500);
    expect(
      state.transactions.find((t) => t.id === "realized-pos_1-3")?.amount,
    ).toBe(100);
    // Tank balance net change from deleting +200 and -200 is 0
    expect(
      state.fundingLocations.find((f) => f.id === "checking_cathay")?.balance,
    ).toBe(9000);
  });

  it("deletePositionDividend rejects DRIP deletion when it would cause oversell", () => {
    useFinanceStore.getState().importState(
      baseState({
        positions: [
          {
            id: "pos_1",
            instrument_id: "inst_1",
            quantity: 1,
            cost_basis: 100,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        transactions: [
          {
            id: "buy-pos_1-1",
            date: "2026-01-01",
            category_id: "system-buy",
            amount: -1000,
            source_funding_id: "checking_cathay",
            dest_funding_id: null,
            description: "買入",
            currency: "TWD",
            exchange_rate: 1,
            updated_at: 1,
            is_deleted: 0,
            kind: "buy",
            position_id: "pos_1",
            quantity: 10,
          },
          {
            id: "div-pos_1-2",
            date: "2026-01-05",
            category_id: "cat_div",
            amount: 200,
            source_funding_id: "checking_cathay",
            dest_funding_id: null,
            description: "配息",
            currency: "TWD",
            exchange_rate: 1,
            updated_at: 2,
            is_deleted: 0,
            kind: "dividend",
            position_id: "pos_1",
            quantity: null,
          },
          {
            id: "drip-pos_1-2",
            date: "2026-01-05",
            category_id: "system-buy",
            amount: -200,
            source_funding_id: "checking_cathay",
            dest_funding_id: null,
            description: "配息再投資",
            currency: "TWD",
            exchange_rate: 1,
            updated_at: 2,
            is_deleted: 0,
            kind: "buy",
            position_id: "pos_1",
            quantity: 2,
          },
          {
            id: "sell-pos_1-3",
            date: "2026-01-10",
            category_id: "system-sell",
            amount: 1100,
            source_funding_id: "checking_cathay",
            dest_funding_id: null,
            description: "賣出",
            currency: "TWD",
            exchange_rate: 1,
            updated_at: 3,
            is_deleted: 0,
            kind: "sell",
            position_id: "pos_1",
            quantity: 11,
          },
        ],
      }),
    );

    const err = useFinanceStore
      .getState()
      .deletePositionDividend({ txId: "div-pos_1-2" });
    expect(err).toContain("賣超");
    const state = useFinanceStore.getState();
    expect(
      state.transactions.find((t) => t.id === "div-pos_1-2")?.is_deleted,
    ).toBe(0);
    expect(
      state.transactions.find((t) => t.id === "drip-pos_1-2")?.is_deleted,
    ).toBe(0);
    expect(state.positions[0].quantity).toBe(1);
  });

  it("deletePositionDividend works from cold-cache positionTrades seed", () => {
    useFinanceStore.getState().importState(
      baseState({
        fundingLocations: [],
        positions: [],
        transactions: [],
      }),
    );
    const coldDiv = {
      id: "div-pos_cold-1",
      date: "2026-02-01",
      category_id: "cat_div",
      amount: 100,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "配息",
      currency: "TWD" as const,
      exchange_rate: 1,
      updated_at: 1,
      is_deleted: 0,
      kind: "dividend" as const,
      position_id: "pos_cold",
      quantity: null,
    };
    const err = useFinanceStore.getState().deletePositionDividend({
      txId: "div-pos_cold-1",
      positionTrades: [coldDiv],
      fundingSeeds: [
        fundingLoc({
          id: "checking_cathay",
          name: "國泰世華 活存",
          kind: "cash",
          balance: 500,
        }),
      ],
    });
    expect(err).toBeNull();
    const state = useFinanceStore.getState();
    expect(
      state.transactions.find((t) => t.id === "div-pos_cold-1")?.is_deleted,
    ).toBe(1);
    expect(
      state.fundingLocations.find((f) => f.id === "checking_cathay")?.balance,
    ).toBe(400);
  });

  it("deletePositionDividend returns error and leaves state untouched when pairedDrip exists and position is missing", () => {
    const buyTx = {
      id: "buy-pos_missing-1",
      date: "2026-01-01",
      category_id: "system-buy",
      amount: -5000,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "買入",
      currency: "TWD" as const,
      exchange_rate: 1,
      updated_at: 1,
      is_deleted: 0 as const,
      kind: "buy" as const,
      position_id: "pos_missing",
      quantity: 10,
    };
    const divTx = {
      id: "div-pos_missing-2",
      date: "2026-02-01",
      category_id: "cat_div",
      amount: 200,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "配息",
      currency: "TWD" as const,
      exchange_rate: 1,
      updated_at: 2,
      is_deleted: 0 as const,
      kind: "dividend" as const,
      position_id: "pos_missing",
      quantity: null,
    };
    const dripTx = {
      id: "drip-pos_missing-2",
      date: "2026-02-01",
      category_id: "system-buy",
      amount: -200,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "配息再投資",
      currency: "TWD" as const,
      exchange_rate: 1,
      updated_at: 2,
      is_deleted: 0 as const,
      kind: "buy" as const,
      position_id: "pos_missing",
      quantity: 2,
    };

    useFinanceStore.getState().importState(
      baseState({
        fundingLocations: [
          fundingLoc({
            id: "checking_cathay",
            name: "國泰世華 活存",
            kind: "cash",
            balance: 500,
          }),
        ],
        positions: [],
        transactions: [buyTx, divTx, dripTx],
      }),
    );

    const err = useFinanceStore.getState().deletePositionDividend({
      txId: "div-pos_missing-2",
    });
    expect(err).toBe("找不到對應持倉");

    const state = useFinanceStore.getState();
    expect(
      state.transactions.find((t) => t.id === "div-pos_missing-2")?.is_deleted,
    ).toBe(0);
    expect(
      state.transactions.find((t) => t.id === "drip-pos_missing-2")?.is_deleted,
    ).toBe(0);
    expect(
      state.fundingLocations.find((f) => f.id === "checking_cathay")?.balance,
    ).toBe(500);
  });

  it("strips PositionView extra fields when storing positionSeed in recordDividend and deletePositionDividend", () => {
    useFinanceStore.getState().importState(
      baseState({
        fundingLocations: [],
        positions: [],
        transactions: [],
      }),
    );

    const viewSeed = {
      id: "pos_seed",
      instrument_id: "inst_seed",
      quantity: 10,
      cost_basis: 1000,
      updated_at: 1,
      is_deleted: 0 as const,
      instrument: {
        id: "inst_seed",
        symbol: "0050",
        name: "元大台灣50",
        currency: "TWD" as const,
        asset_class: "etf" as const,
        last_price: 150,
        last_price_at: 1,
        updated_at: 1,
        is_deleted: 0 as const,
      },
      market_value: 1500,
      unrealized_pnl: 500,
    };

    const fundingSeed = fundingLoc({
      id: "checking_cathay",
      name: "國泰世華 活存",
      kind: "cash",
      balance: 500,
    });

    useFinanceStore.getState().recordDividend({
      positionId: "pos_seed",
      cashTankId: "checking_cathay",
      amount: 200,
      categoryId: "cat_div",
      reinvest: true,
      reinvestQuantity: 2,
      positionSeed: viewSeed,
      instrumentSeed: viewSeed.instrument,
      fundingSeeds: [fundingSeed],
    });

    const afterRecord = useFinanceStore.getState().positions[0];
    expect(Object.keys(afterRecord).sort()).toEqual([
      "cost_basis",
      "id",
      "instrument_id",
      "is_deleted",
      "quantity",
      "updated_at",
    ]);
    expect("instrument" in afterRecord).toBe(false);
    expect("market_value" in afterRecord).toBe(false);
    expect("unrealized_pnl" in afterRecord).toBe(false);

    const divTx = useFinanceStore
      .getState()
      .transactions.find((t) => t.kind === "dividend");
    if (!divTx) throw new Error("expected dividend transaction");

    const err = useFinanceStore.getState().deletePositionDividend({
      txId: divTx.id,
      positionSeed: viewSeed,
      fundingSeeds: [fundingSeed],
    });
    expect(err).toBeNull();

    const afterDelete = useFinanceStore.getState().positions[0];
    expect(Object.keys(afterDelete).sort()).toEqual([
      "cost_basis",
      "id",
      "instrument_id",
      "is_deleted",
      "quantity",
      "updated_at",
    ]);
    expect("instrument" in afterDelete).toBe(false);
    expect("market_value" in afterDelete).toBe(false);
    expect("unrealized_pnl" in afterDelete).toBe(false);
  });

  it("ensureDefaultDividendCategory reuses existing 配息 category without mutating state", () => {
    useFinanceStore.getState().importState(
      baseState({
        groups: [{ id: "g_inv", name: "投資", updated_at: 1, is_deleted: 0 }],
        categories: [
          {
            id: "c_existing_div",
            group_id: "g_inv",
            name: "ETF配息",
            type: "income",
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      }),
    );

    const id = useFinanceStore.getState().ensureDefaultDividendCategory();
    expect(id).toBe("c_existing_div");
    expect(useFinanceStore.getState().groups).toHaveLength(1);
    expect(useFinanceStore.getState().categories).toHaveLength(1);
  });

  it("ensureDefaultDividendCategory ignores 股息/薪資 and creates 投資 + 配息, reusing existing 投資 group or reviving soft-deleted default", () => {
    // 1) No 投資 group, only 薪資 & 股息 -> creates group_invest_default & cat_invest_dividend_default
    useFinanceStore.getState().importState(
      baseState({
        groups: [{ id: "g_sal", name: "日常", updated_at: 1, is_deleted: 0 }],
        categories: [
          {
            id: "c_sal",
            group_id: "g_sal",
            name: "薪資",
            type: "income",
            updated_at: 1,
            is_deleted: 0,
          },
          {
            id: "c_stock_div",
            group_id: "g_sal",
            name: "股息",
            type: "income",
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      }),
    );

    const createdId = useFinanceStore
      .getState()
      .ensureDefaultDividendCategory();
    expect(createdId).toBe("cat_invest_dividend_default");
    const st1 = useFinanceStore.getState();
    expect(
      st1.groups.find((g) => g.id === "group_invest_default"),
    ).toMatchObject({
      id: "group_invest_default",
      name: "投資",
      is_deleted: 0,
    });
    expect(
      st1.categories.find((c) => c.id === "cat_invest_dividend_default"),
    ).toMatchObject({
      id: "cat_invest_dividend_default",
      group_id: "group_invest_default",
      name: "配息",
      type: "income",
      is_deleted: 0,
    });

    // 2) Existing 投資 group without 配息 -> reuses existing 投資 group without duplicating it
    useFinanceStore.getState().importState(
      baseState({
        groups: [
          { id: "g_custom_inv", name: "投資", updated_at: 1, is_deleted: 0 },
        ],
        categories: [
          {
            id: "c_stock_div",
            group_id: "g_custom_inv",
            name: "股息",
            type: "income",
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      }),
    );

    const createdUnderCustom = useFinanceStore
      .getState()
      .ensureDefaultDividendCategory();
    expect(createdUnderCustom).toBe("cat_invest_dividend_default");
    const st2 = useFinanceStore.getState();
    expect(st2.groups).toHaveLength(1);
    expect(st2.groups[0].id).toBe("g_custom_inv");
    expect(
      st2.categories.find((c) => c.id === "cat_invest_dividend_default")
        ?.group_id,
    ).toBe("g_custom_inv");

    // 3) Soft-deleted cat_invest_dividend_default -> revives it in place
    useFinanceStore.getState().importState(
      baseState({
        groups: [
          {
            id: "group_invest_default",
            name: "投資",
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        categories: [
          {
            id: "cat_invest_dividend_default",
            group_id: "group_invest_default",
            name: "配息",
            type: "income",
            updated_at: 1,
            is_deleted: 1,
          },
        ],
      }),
    );

    const revivedId = useFinanceStore
      .getState()
      .ensureDefaultDividendCategory();
    expect(revivedId).toBe("cat_invest_dividend_default");
    const st3 = useFinanceStore.getState();
    expect(st3.categories).toHaveLength(1);
    expect(st3.categories[0]).toMatchObject({
      id: "cat_invest_dividend_default",
      is_deleted: 0,
    });
  });

  it("ensureDefaultDividendCategory preserves customized active default group/category ids and reuses cold-cache seeds group", () => {
    // 1) Active DEFAULT_DIVIDEND_CATEGORY_ID renamed or changed to expense -> preserved, fresh id created
    useFinanceStore.getState().importState(
      baseState({
        groups: [
          {
            id: "g_invest",
            name: "投資",
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        categories: [
          {
            id: "cat_invest_dividend_default",
            group_id: "g_invest",
            name: "其他收益",
            type: "expense",
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      }),
    );

    const freshCatId = useFinanceStore
      .getState()
      .ensureDefaultDividendCategory();
    expect(freshCatId).not.toBe("cat_invest_dividend_default");
    expect(freshCatId.startsWith("cat_invest_dividend_")).toBe(true);
    const st1 = useFinanceStore.getState();
    expect(
      st1.categories.find((c) => c.id === "cat_invest_dividend_default"),
    ).toMatchObject({
      name: "其他收益",
      type: "expense",
    });
    expect(st1.categories.find((c) => c.id === freshCatId)).toMatchObject({
      group_id: "g_invest",
      name: "配息",
      type: "income",
      is_deleted: 0,
    });

    // 2) Active DEFAULT_INVEST_GROUP_ID renamed -> preserved, fresh group id created
    useFinanceStore.getState().importState(
      baseState({
        groups: [
          {
            id: "group_invest_default",
            name: "資產",
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        categories: [],
      }),
    );

    const catUnderFreshGroup = useFinanceStore
      .getState()
      .ensureDefaultDividendCategory();
    const st2 = useFinanceStore.getState();
    expect(
      st2.groups.find((g) => g.id === "group_invest_default"),
    ).toMatchObject({
      name: "資產",
    });
    const newInvestGroup = st2.groups.find(
      (g) => g.id !== "group_invest_default" && g.name === "投資",
    );
    expect(newInvestGroup).toBeDefined();
    expect(newInvestGroup?.id.startsWith("group_invest_")).toBe(true);
    expect(
      st2.categories.find((c) => c.id === catUnderFreshGroup)?.group_id,
    ).toBe(newInvestGroup?.id);

    // 3) Cold-cache seeds-only 投資 group -> reuses seed group id without adding duplicate to state.groups
    useFinanceStore.getState().importState(
      baseState({
        groups: [],
        categories: [],
      }),
    );

    const catFromSeed = useFinanceStore
      .getState()
      .ensureDefaultDividendCategory({
        groups: [
          {
            id: "g_remote_invest",
            name: "投資",
            updated_at: 10,
            is_deleted: 0,
          },
        ],
        categories: [],
      });
    const st3 = useFinanceStore.getState();
    expect(st3.groups).toHaveLength(0);
    expect(st3.categories.find((c) => c.id === catFromSeed)).toMatchObject({
      group_id: "g_remote_invest",
      name: "配息",
      type: "income",
    });
  });

  it("deleteTank soft-deletes funding location", () => {
    useFinanceStore.getState().deleteTank("checking_cathay");
    expect(
      useFinanceStore
        .getState()
        .fundingLocations.find((f) => f.id === "checking_cathay")?.is_deleted,
    ).toBe(1);
  });

  it("merges legacy retirementPlans missing target mode fields with safe defaults", () => {
    useFinanceStore.getState().mergeServerData(
      {
        retirementPlans: [
          {
            id: "default",
            birth_year: 1991,
            target_retirement_age: 62,
            life_expectancy_age: 90,
            pre_retire_monthly_contribution: 10000,
            post_retire_monthly_expense: 50000,
            inflation_rate_pct: 2,
            cash_return_pct: 1.5,
            invest_pre_return_pct: 6.5,
            invest_post_return_pct: 4.5,
            display_mode: "real",
            linked_funding_ids: [],
            linked_instrument_ids: [],
            linked_book_ids: [],
            updated_at: 500,
            is_deleted: 0,
          } as never,
        ],
      },
      999,
    );

    const merged = useFinanceStore.getState().retirementPlans[0];
    expect(merged).toMatchObject({
      id: "default",
      birth_year: 1991,
      target_mode: "living_expense",
      swr_pct: 4,
      deduct_pensions_from_target: false,
      target_monthly_passive_income_twd: 60000,
      target_final_asset_twd: 10000000,
      final_asset_checkpoint: "life_expectancy",
    });
  });

  it("normalizes retirementCashflowEvent end_age/endAge with empty string and range clamp", () => {
    const camel = normalizeRetirementCashflowEvent({
      id: "ev_camel",
      name: "教育金",
      category: "education",
      direction: "outflow",
      amount: 100_000,
      frequency: "yearly",
      start_age: 42,
      endAge: 55,
      is_inflation_adjusted: 1,
      notes: null,
      updated_at: 100,
      is_deleted: 0,
    });
    expect(camel.end_age).toBe(55);

    const blankEndAge = normalizeRetirementCashflowEvent({
      id: "ev_blank",
      name: "房貸",
      category: "housing",
      direction: "outflow",
      amount: 30_000,
      frequency: "monthly",
      start_age: 40,
      end_age: "" as unknown as number,
      is_inflation_adjusted: 0,
      notes: null,
      updated_at: 100,
      is_deleted: 0,
    });
    expect(blankEndAge.end_age).toBeNull();

    const clamped = normalizeRetirementCashflowEvent({
      id: "ev_clamp",
      name: "里程碑",
      category: "milestone",
      direction: "inflow",
      amount: 500_000,
      frequency: "one_time",
      start_age: 60,
      end_age: 180,
      is_inflation_adjusted: 1,
      notes: null,
      updated_at: 100,
      is_deleted: 0,
    });
    expect(clamped.end_age).toBe(120);
  });
});

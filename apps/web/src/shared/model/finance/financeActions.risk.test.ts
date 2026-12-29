import { beforeEach, describe, expect, it } from "vitest";
import { useFinanceStore } from "@/shared/model/finance/financeStore";
import { DEFAULT_TANK_TYPES } from "@/shared/model/finance/tankTypes";
import type { SystemState } from "@/shared/model/finance/types";

function baseState(patch: Partial<SystemState> = {}): SystemState {
  return {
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
      { id: "group_expense", name: "固定支出", updated_at: 0, is_deleted: 0 },
      { id: "group_income", name: "薪資明細", updated_at: 0, is_deleted: 0 },
    ],
    categories: [
      {
        id: "cat_phone",
        group_id: "group_expense",
        name: "手機",
        type: "expense",
        updated_at: 0,
        is_deleted: 0,
      },
      {
        id: "cat_realized",
        group_id: "group_income",
        name: "已實現損益",
        type: "income",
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

function seedOpenLedger() {
  useFinanceStore.getState().importState(
    baseState({
      ledgers: [
        {
          id: "led1",
          name: "沖繩",
          start_date: "2026-01-01",
          end_date: null,
          note: null,
          status: "open",
          owner_user_id: "owner1",
          sharing_paused: 0,
          sharing_paused_at: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      ledgerCategories: [
        {
          id: "lcat1",
          ledger_id: "led1",
          name: "餐飲",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      ledgerMembers: [
        {
          ledger_id: "led1",
          user_id: "owner1",
          role: "owner",
          nickname: "Owner",
          updated_at: 1,
        },
        {
          ledger_id: "led1",
          user_id: "editor1",
          role: "editor",
          nickname: "Ed",
          updated_at: 1,
        },
      ],
    }),
  );
}

describe("financeActions risk paths", () => {
  beforeEach(() => {
    useFinanceStore.getState().importState(baseState());
  });

  it("saveLedgerExpense rejects invalid splits without writing", () => {
    seedOpenLedger();
    useFinanceStore.getState().saveLedgerExpense({
      id: "exp-bad",
      ledger_id: "led1",
      date: "2026-01-02",
      category_id: "lcat1",
      entry_type: "expense",
      amount_twd: 100,
      amount_foreign: 0,
      foreign_currency: null,
      fee_twd: 0,
      description: "壞分攤",
      payer: null,
      payer_user_id: "owner1",
      pay_splits: [{ user_id: "owner1", amount_twd: 50 }],
      cost_shares: [{ user_id: "owner1", amount_twd: 100 }],
      created_by: "owner1",
      receipts: [],
      receipt_url: null,
      voice_note_url: null,
      source: "manual",
      settled_tx_id: null,
      is_deleted: 0,
    });
    expect(useFinanceStore.getState().ledgerExpenses).toHaveLength(0);
  });

  it("saveLedgerExpense and deleteLedgerExpense no-op when ledger closed", () => {
    seedOpenLedger();
    useFinanceStore.getState().closeLedger("led1", "owner1");
    expect(useFinanceStore.getState().ledgers[0].status).toBe("closed");

    useFinanceStore.getState().saveLedgerExpense({
      id: "exp1",
      ledger_id: "led1",
      date: "2026-01-02",
      category_id: "lcat1",
      entry_type: "expense",
      amount_twd: 100,
      amount_foreign: 0,
      foreign_currency: null,
      fee_twd: 0,
      description: null,
      payer: null,
      payer_user_id: "owner1",
      pay_splits: [{ user_id: "owner1", amount_twd: 100 }],
      cost_shares: [{ user_id: "owner1", amount_twd: 100 }],
      created_by: "owner1",
      receipts: [],
      receipt_url: null,
      voice_note_url: null,
      source: "manual",
      settled_tx_id: null,
      is_deleted: 0,
    });
    expect(useFinanceStore.getState().ledgerExpenses).toHaveLength(0);

    useFinanceStore.getState().importState(
      baseState({
        ledgers: [
          {
            id: "led1",
            name: "沖繩",
            start_date: "2026-01-01",
            end_date: "2026-01-10",
            note: null,
            status: "closed",
            owner_user_id: "owner1",
            sharing_paused: 0,
            sharing_paused_at: null,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        ledgerExpenses: [
          {
            id: "exp-existing",
            ledger_id: "led1",
            date: "2026-01-02",
            category_id: "lcat1",
            entry_type: "expense",
            amount_twd: 100,
            amount_foreign: 0,
            foreign_currency: null,
            fee_twd: 0,
            description: null,
            payer: null,
            payer_user_id: "owner1",
            pay_splits: [{ user_id: "owner1", amount_twd: 100 }],
            cost_shares: [{ user_id: "owner1", amount_twd: 100 }],
            created_by: "owner1",
            receipts: [],
            receipt_url: null,
            voice_note_url: null,
            source: "manual",
            settled_tx_id: null,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        ledgerMembers: [
          {
            ledger_id: "led1",
            user_id: "owner1",
            role: "owner",
            nickname: null,
            updated_at: 1,
          },
        ],
      }),
    );

    useFinanceStore.getState().deleteLedgerExpense("exp-existing");
    expect(
      useFinanceStore
        .getState()
        .ledgerExpenses.find((e) => e.id === "exp-existing")?.is_deleted,
    ).toBe(0);
  });

  it("closeLedger succeeds for owner and rejects non-owner", () => {
    seedOpenLedger();
    expect(useFinanceStore.getState().closeLedger("led1", "editor1")).toBe(
      "僅帳本擁有者可關閉帳本",
    );
    expect(useFinanceStore.getState().ledgers[0].status).toBe("open");

    expect(useFinanceStore.getState().closeLedger("led1", "owner1")).toBeNull();
    expect(useFinanceStore.getState().ledgers[0].status).toBe("closed");
  });

  it("reopenLedger succeeds for owner", () => {
    seedOpenLedger();
    useFinanceStore.getState().closeLedger("led1", "owner1");
    expect(useFinanceStore.getState().reopenLedger("led1", "editor1")).toBe(
      "僅帳本擁有者可重新開啟帳本",
    );
    expect(
      useFinanceStore.getState().reopenLedger("led1", "owner1"),
    ).toBeNull();
    expect(useFinanceStore.getState().ledgers[0].status).toBe("open");
  });

  it("closeLedger／reopenLedger accept RQ seed when store misses", () => {
    const seed = {
      id: "led-rq",
      name: "RQ only",
      start_date: "2026-01-01",
      end_date: null as string | null,
      note: null as string | null,
      status: "open" as const,
      owner_user_id: "owner1",
      sharing_paused: 0 as const,
      sharing_paused_at: null as number | null,
      updated_at: 1,
      is_deleted: 0 as const,
    };
    expect(useFinanceStore.getState().ledgers).toHaveLength(0);
    expect(
      useFinanceStore.getState().closeLedger("led-rq", "owner1", seed),
    ).toBeNull();
    expect(useFinanceStore.getState().ledgers).toEqual([
      expect.objectContaining({ id: "led-rq", status: "closed" }),
    ]);
    useFinanceStore.setState({ ledgers: [] });
    const closedSeed = { ...seed, status: "closed" as const };
    expect(
      useFinanceStore.getState().reopenLedger("led-rq", "owner1", closedSeed),
    ).toBeNull();
    expect(useFinanceStore.getState().ledgers).toEqual([
      expect.objectContaining({ id: "led-rq", status: "open" }),
    ]);
  });

  it("closePortfolioBook accepts RQ seed when store misses", () => {
    const seed = {
      id: "book-rq",
      name: "RQ book",
      currency: "TWD" as const,
      status: "open" as const,
      owner_user_id: "owner1",
      sharing_paused: 0 as const,
      sharing_paused_at: null as number | null,
      updated_at: 1,
      is_deleted: 0 as const,
    };
    expect(
      useFinanceStore.getState().closePortfolioBook("book-rq", "owner1"),
    ).toBe("投資簿不存在");
    expect(
      useFinanceStore.getState().closePortfolioBook("book-rq", "owner1", seed),
    ).toBeNull();
    expect(useFinanceStore.getState().portfolioBooks).toEqual([
      expect.objectContaining({ id: "book-rq", status: "closed" }),
    ]);
  });

  it("deleteLedgerCategory blocked when expense references it", () => {
    seedOpenLedger();
    useFinanceStore.getState().saveLedgerExpense({
      id: "exp1",
      ledger_id: "led1",
      date: "2026-01-02",
      category_id: "lcat1",
      entry_type: "expense",
      amount_twd: 100,
      amount_foreign: 0,
      foreign_currency: null,
      fee_twd: 0,
      description: null,
      payer: null,
      payer_user_id: "owner1",
      pay_splits: [{ user_id: "owner1", amount_twd: 100 }],
      cost_shares: [{ user_id: "owner1", amount_twd: 100 }],
      created_by: "owner1",
      receipts: [],
      receipt_url: null,
      voice_note_url: null,
      source: "manual",
      settled_tx_id: null,
      is_deleted: 0,
    });

    expect(useFinanceStore.getState().deleteLedgerCategory("lcat1")).toBe(
      "尚有明細使用此科目，無法刪除",
    );

    useFinanceStore.getState().deleteLedgerExpense("exp1");
    expect(useFinanceStore.getState().deleteLedgerCategory("lcat1")).toBeNull();
    expect(
      useFinanceStore.getState().ledgerCategories.find((c) => c.id === "lcat1")
        ?.is_deleted,
    ).toBe(1);
  });

  it("deleteCategoryGroup soft-deletes child categories", () => {
    useFinanceStore.getState().deleteCategoryGroup("group_expense");
    const state = useFinanceStore.getState();
    expect(state.groups.find((g) => g.id === "group_expense")?.is_deleted).toBe(
      1,
    );
    expect(state.categories.find((c) => c.id === "cat_phone")?.is_deleted).toBe(
      1,
    );
    expect(
      state.categories.find((c) => c.id === "cat_realized")?.is_deleted,
    ).toBe(0);
  });

  it("moveCategoryItem updates group_id only; rejects duplicate and leaves state", () => {
    const before = useFinanceStore
      .getState()
      .categories.find((c) => c.id === "cat_phone");
    expect(before?.group_id).toBe("group_expense");

    const ok = useFinanceStore
      .getState()
      .moveCategoryItem("cat_phone", "group_income");
    expect(ok.ok).toBe(true);
    const moved = useFinanceStore
      .getState()
      .categories.find((c) => c.id === "cat_phone");
    expect(moved?.group_id).toBe("group_income");
    expect(moved?.name).toBe(before?.name);
    expect(moved?.type).toBe(before?.type);

    useFinanceStore.getState().addCategoryItem({
      id: "cat_other_phone",
      group_id: "group_expense",
      name: moved?.name || "電話費",
      type: "expense",
      updated_at: 1,
      is_deleted: 0,
    });
    const snap = useFinanceStore.getState().categories.map((c) => ({ ...c }));
    const rejected = useFinanceStore
      .getState()
      .moveCategoryItem("cat_phone", "group_expense");
    expect(rejected).toEqual({ ok: false, reason: "duplicate_name" });
    expect(useFinanceStore.getState().categories).toEqual(snap);
  });

  it("updateCategoryItem writes type; blank name keeps name", () => {
    const before = useFinanceStore
      .getState()
      .categories.find((c) => c.id === "cat_phone");
    expect(before?.type).toBe("expense");
    expect(before?.name).toBeTruthy();

    useFinanceStore.getState().updateCategoryItem("cat_phone", {
      type: "income",
    });
    expect(
      useFinanceStore.getState().categories.find((c) => c.id === "cat_phone")
        ?.type,
    ).toBe("income");

    useFinanceStore.getState().updateCategoryItem("cat_phone", {
      name: "   ",
      type: "expense",
    });
    const after = useFinanceStore
      .getState()
      .categories.find((c) => c.id === "cat_phone");
    expect(after?.name).toBe(before?.name);
    expect(after?.type).toBe("expense");

    useFinanceStore.getState().updateCategoryItem("cat_phone", {
      name: "通訊費",
      type: "expense",
    });
    expect(
      useFinanceStore.getState().categories.find((c) => c.id === "cat_phone")
        ?.name,
    ).toBe("通訊費");
  });

  it("transferBetweenTanks ignores zero/same-tank and duplicate deterministic id", () => {
    const s = useFinanceStore.getState();
    s.transferBetweenTanks("checking_cathay", "checking_cathay", 100);
    s.transferBetweenTanks("checking_cathay", "credit_fubon", 0);
    expect(useFinanceStore.getState().transactions).toHaveLength(0);

    s.transferBetweenTanks("checking_cathay", "credit_fubon", 50, {
      id: "xfer-1",
      date: "2026-01-01",
      allowCreditCard: true,
    });
    s.transferBetweenTanks("checking_cathay", "credit_fubon", 50, {
      id: "xfer-1",
      date: "2026-01-02",
      allowCreditCard: true,
    });
    expect(useFinanceStore.getState().transactions).toHaveLength(1);
    expect(useFinanceStore.getState().transactions[0].id).toBe("xfer-1");
  });

  it("sellPosition realizes PnL and rejects oversell", () => {
    const s = useFinanceStore.getState();
    s.saveTransaction({
      id: "tx-cash",
      date: "2026-01-01",
      category_id: "cat_phone",
      amount: 10000,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "存款",
      currency: "TWD",
      exchange_rate: 1,
      is_deleted: 0,
    });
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
    s.buyPosition({
      instrumentId: "inst_1",
      cashTankId: "checking_cathay",
      quantity: 10,
      amount: 1000,
      date: "2026-01-02",
    });

    const posId = useFinanceStore.getState().positions[0].id;
    const beforeTx = useFinanceStore.getState().transactions.length;

    s.sellPosition({
      positionId: posId,
      cashTankId: "checking_cathay",
      quantity: 4,
      proceeds: 500,
      realizedCategoryId: "cat_realized",
      date: "2026-01-03",
    });

    const after = useFinanceStore.getState();
    expect(after.positions[0].quantity).toBe(6);
    expect(after.positions[0].cost_basis).toBe(600);
    expect(after.transactions.length).toBe(beforeTx + 2);
    const realized = after.transactions.find((t) => t.kind === "realized");
    expect(realized?.amount).toBe(100);

    s.sellPosition({
      positionId: posId,
      cashTankId: "checking_cathay",
      quantity: 99,
      proceeds: 1000,
      realizedCategoryId: "cat_realized",
      date: "2026-01-04",
    });
    expect(useFinanceStore.getState().positions[0].quantity).toBe(6);
    expect(useFinanceStore.getState().transactions.length).toBe(beforeTx + 2);
  });

  it("sellPosition accepts RQ positionSeed when store positions empty", () => {
    const s = useFinanceStore.getState();
    s.saveTransaction({
      id: "tx-cash-seed",
      date: "2026-01-01",
      category_id: "cat_phone",
      amount: 5000,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "存款",
      currency: "TWD",
      exchange_rate: 1,
      is_deleted: 0,
    });
    useFinanceStore.setState({ positions: [] });
    const seed = {
      id: "pos_cold",
      instrument_id: "inst_cold",
      quantity: 10,
      cost_basis: 1000,
      updated_at: 1,
      is_deleted: 0 as const,
    };
    s.sellPosition({
      positionId: "pos_cold",
      cashTankId: "checking_cathay",
      quantity: 2,
      proceeds: 300,
      realizedCategoryId: "cat_realized",
      date: "2026-01-03",
      positionSeed: seed,
    });
    const after = useFinanceStore.getState();
    expect(after.positions.find((p) => p.id === "pos_cold")?.quantity).toBe(8);
    expect(after.transactions.some((t) => t.kind === "sell")).toBe(true);
  });

  it("editPositionTrade replays from positionTrades when store txs empty", () => {
    const buyTx = {
      id: "buy-cold-1",
      date: "2026-01-01",
      category_id: "system-buy",
      amount: -1000,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "買入",
      currency: "TWD" as const,
      exchange_rate: 1,
      updated_at: 1,
      is_deleted: 0 as const,
      kind: "buy" as const,
      position_id: "pos_edit",
      quantity: 10,
    };
    useFinanceStore.setState({
      transactions: [],
      positions: [],
    });
    const err = useFinanceStore.getState().editPositionTrade({
      txId: "buy-cold-1",
      quantity: 8,
      amount: 800,
      positionTrades: [buyTx],
      positionSeed: {
        id: "pos_edit",
        instrument_id: "inst_x",
        quantity: 10,
        cost_basis: 1000,
        updated_at: 1,
        is_deleted: 0,
      },
    });
    expect(err).toBeNull();
    const after = useFinanceStore.getState();
    expect(
      after.transactions.find((t) => t.id === "buy-cold-1")?.quantity,
    ).toBe(8);
    expect(after.positions.find((p) => p.id === "pos_edit")?.quantity).toBe(8);
    expect(after.positions.find((p) => p.id === "pos_edit")?.cost_basis).toBe(
      800,
    );
  });

  it("deletePositionBuy restores the tank and recomputes later realized pnl", () => {
    const s = useFinanceStore.getState();
    s.saveTransaction({
      id: "tx-cash-cancel",
      date: "2026-01-01",
      category_id: "cat_phone",
      amount: 10000,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "存款",
      currency: "TWD",
      exchange_rate: 1,
      is_deleted: 0,
    });
    s.upsertInstrument({
      id: "inst_cancel",
      symbol: "0050",
      name: "元大台灣50",
      currency: "TWD",
      asset_class: "etf",
      last_price: 100,
      last_price_at: 1,
      updated_at: 1,
      is_deleted: 0,
    });
    s.buyPosition({
      id: "buy-a",
      instrumentId: "inst_cancel",
      cashTankId: "checking_cathay",
      quantity: 10,
      amount: 1000,
      date: "2026-01-02",
    });
    s.buyPosition({
      id: "buy-b",
      instrumentId: "inst_cancel",
      cashTankId: "checking_cathay",
      quantity: 10,
      amount: 2000,
      date: "2026-01-03",
    });
    const posId = useFinanceStore.getState().positions[0].id;
    s.sellPosition({
      positionId: posId,
      cashTankId: "checking_cathay",
      quantity: 10,
      proceeds: 1800,
      realizedCategoryId: "cat_realized",
      date: "2026-01-04",
    });
    const before = useFinanceStore
      .getState()
      .fundingLocations.find((f) => f.id === "checking_cathay")?.balance;

    const err = useFinanceStore.getState().deletePositionBuy({ txId: "buy-b" });
    expect(err).toBeNull();
    const after = useFinanceStore.getState();
    expect(after.transactions.find((t) => t.id === "buy-b")?.is_deleted).toBe(
      1,
    );
    expect(after.positions.find((p) => p.id === posId)?.quantity).toBe(0);
    expect(after.positions.find((p) => p.id === posId)?.cost_basis).toBe(0);
    expect(after.transactions.find((t) => t.kind === "realized")?.amount).toBe(
      800,
    );
    expect(
      after.fundingLocations.find((f) => f.id === "checking_cathay")?.balance,
    ).toBe((before ?? 0) + 2000);
  });

  it("deletePositionBuy rejects an oversell and writes nothing", () => {
    const s = useFinanceStore.getState();
    s.saveTransaction({
      id: "tx-cash-oversell",
      date: "2026-01-01",
      category_id: "cat_phone",
      amount: 10000,
      source_funding_id: "checking_cathay",
      dest_funding_id: null,
      description: "存款",
      currency: "TWD",
      exchange_rate: 1,
      is_deleted: 0,
    });
    s.upsertInstrument({
      id: "inst_over",
      symbol: "2330",
      name: "台積電",
      currency: "TWD",
      asset_class: "stock",
      last_price: 100,
      last_price_at: 1,
      updated_at: 1,
      is_deleted: 0,
    });
    s.buyPosition({
      id: "buy-only",
      instrumentId: "inst_over",
      cashTankId: "checking_cathay",
      quantity: 10,
      amount: 1000,
      date: "2026-01-02",
    });
    const posId = useFinanceStore.getState().positions[0].id;
    s.sellPosition({
      positionId: posId,
      cashTankId: "checking_cathay",
      quantity: 10,
      proceeds: 1000,
      realizedCategoryId: "cat_realized",
      date: "2026-01-03",
    });
    const before = useFinanceStore.getState();
    const balance = before.fundingLocations.find(
      (f) => f.id === "checking_cathay",
    )?.balance;
    const err = before.deletePositionBuy({ txId: "buy-only" });
    expect(err).toContain("賣超");
    const after = useFinanceStore.getState();
    expect(
      after.transactions.find((t) => t.id === "buy-only")?.is_deleted,
    ).toBe(0);
    expect(after.positions.find((p) => p.id === posId)?.quantity).toBe(0);
    expect(
      after.fundingLocations.find((f) => f.id === "checking_cathay")?.balance,
    ).toBe(balance);
    expect(after.transactions.find((t) => t.kind === "realized")?.amount).toBe(
      0,
    );
  });

  it("deletePositionBuy replays from positionTrades when store txs empty", () => {
    const buyTx = {
      id: "buy-cold-del",
      date: "2026-01-01",
      category_id: "system-buy",
      amount: -400,
      source_funding_id: "tank-cold",
      dest_funding_id: null,
      description: "買入",
      currency: "TWD" as const,
      exchange_rate: 1,
      updated_at: 1,
      is_deleted: 0 as const,
      kind: "buy" as const,
      position_id: "pos_cold_del",
      quantity: 4,
    };
    useFinanceStore.setState({
      transactions: [],
      positions: [],
      fundingLocations: [],
    });
    const err = useFinanceStore.getState().deletePositionBuy({
      txId: "buy-cold-del",
      positionTrades: [buyTx],
      positionSeed: {
        id: "pos_cold_del",
        instrument_id: "inst_cold",
        quantity: 4,
        cost_basis: 400,
        updated_at: 1,
        is_deleted: 0,
      },
      fundingSeeds: [
        {
          id: "tank-cold",
          name: "冷水箱",
          kind: "cash",
          bank_id: null,
          currency: "TWD",
          balance: 500,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    expect(err).toBeNull();
    const after = useFinanceStore.getState();
    expect(
      after.transactions.find((t) => t.id === "buy-cold-del")?.is_deleted,
    ).toBe(1);
    expect(after.positions.find((p) => p.id === "pos_cold_del")?.quantity).toBe(
      0,
    );
    expect(
      after.positions.find((p) => p.id === "pos_cold_del")?.cost_basis,
    ).toBe(0);
    expect(
      after.fundingLocations.find((f) => f.id === "tank-cold")?.balance,
    ).toBe(900);
  });

  it("transferBetweenTanks with fundingLocations: same currency ok, cross-currency and card rejected", () => {
    useFinanceStore.getState().importState(
      baseState({
        banks: [
          {
            id: "b1",
            name: "國泰",
            typical_statement_day: 15,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        fundingLocations: [
          {
            id: "cash_twd",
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
          {
            id: "acc_twd",
            name: "活存",
            kind: "bank_account",
            bank_id: "b1",
            currency: "TWD",
            balance: 0,
            card_last4: null,
            can_pay: 1,
            updated_at: 1,
            is_deleted: 0,
          },
          {
            id: "acc_usd",
            name: "外幣",
            kind: "bank_account",
            bank_id: "b1",
            currency: "USD",
            balance: 0,
            card_last4: null,
            can_pay: 1,
            updated_at: 1,
            is_deleted: 0,
          },
          {
            id: "card",
            name: "卡",
            kind: "credit_card",
            bank_id: "b1",
            currency: "TWD",
            balance: 0,
            card_last4: "1234",
            can_pay: 1,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      }),
    );
    const s = useFinanceStore.getState();
    s.transferBetweenTanks("cash_twd", "acc_twd", 100, { date: "2026-03-01" });
    expect(useFinanceStore.getState().transactions).toHaveLength(1);

    s.transferBetweenTanks("cash_twd", "acc_usd", 50, { date: "2026-03-02" });
    expect(useFinanceStore.getState().transactions).toHaveLength(1);

    s.transferBetweenTanks("cash_twd", "card", 50, { date: "2026-03-03" });
    expect(useFinanceStore.getState().transactions).toHaveLength(1);

    s.transferBetweenTanks("cash_twd", "card", 50, {
      date: "2026-03-04",
      allowCreditCard: true,
    });
    expect(useFinanceStore.getState().transactions).toHaveLength(2);
  });
});

describe("ledger category templates", () => {
  beforeEach(() => {
    useFinanceStore.getState().importState(baseState());
  });

  it("saves and soft-deletes templates", () => {
    const s = useFinanceStore.getState();
    expect(
      s.saveLedgerCategoryTemplate({
        id: "tpl1",
        name: "出差",
        names: ["交通", "餐飲"],
        is_deleted: 0,
      }),
    ).toBeNull();
    expect(
      useFinanceStore
        .getState()
        .ledgerCategoryTemplates.find((t) => t.id === "tpl1")?.names,
    ).toEqual(["交通", "餐飲"]);

    useFinanceStore.getState().deleteLedgerCategoryTemplate("tpl1");
    expect(
      useFinanceStore
        .getState()
        .ledgerCategoryTemplates.find((t) => t.id === "tpl1")?.is_deleted,
    ).toBe(1);
  });

  it("saveLedger applies template, default, or blocks missing template", () => {
    useFinanceStore.getState().importState(
      baseState({
        ledgerCategoryTemplates: [
          {
            id: "tpl_ok",
            name: "精簡",
            names: ["撥入", "其他"],
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      }),
    );

    const mk = (id: string) => ({
      id,
      name: id,
      start_date: "2026-01-01",
      end_date: null,
      note: null,
      status: "open" as const,
      owner_user_id: "u1",
      sharing_paused: 0 as const,
      sharing_paused_at: null,
      is_deleted: 0 as const,
    });

    expect(
      useFinanceStore.getState().saveLedger(mk("led_tpl"), {
        ownerUserId: "u1",
        categoryTemplateId: "tpl_ok",
      }),
    ).toBeNull();
    const fromTpl = useFinanceStore
      .getState()
      .ledgerCategories.filter(
        (c) => c.ledger_id === "led_tpl" && c.is_deleted !== 1,
      );
    expect(fromTpl.map((c) => c.name)).toEqual(["撥入", "其他"]);

    expect(
      useFinanceStore
        .getState()
        .saveLedger(mk("led_def"), { ownerUserId: "u1" }),
    ).toBeNull();
    const fromDef = useFinanceStore
      .getState()
      .ledgerCategories.filter(
        (c) => c.ledger_id === "led_def" && c.is_deleted !== 1,
      );
    expect(fromDef.length).toBeGreaterThan(2);

    const before = useFinanceStore.getState().ledgers.length;
    expect(
      useFinanceStore.getState().saveLedger(mk("led_miss"), {
        ownerUserId: "u1",
        categoryTemplateId: "gone",
      }),
    ).toMatch(/找不到/);
    expect(useFinanceStore.getState().ledgers.length).toBe(before);
    expect(
      useFinanceStore
        .getState()
        .ledgerCategories.some((c) => c.ledger_id === "led_miss"),
    ).toBe(false);
  });

  it("saveLedger applies categoryTemplateNames without store row (107 cold cache)", () => {
    useFinanceStore.getState().importState({
      ...baseState(),
      ledgerCategoryTemplates: [],
    });
    const mk = (id: string) => ({
      id,
      name: id,
      start_date: "2026-01-01",
      end_date: null,
      note: null,
      status: "open" as const,
      owner_user_id: "u1",
      sharing_paused: 0 as const,
      sharing_paused_at: null,
      is_deleted: 0 as const,
    });
    expect(
      useFinanceStore.getState().saveLedger(mk("led_names"), {
        ownerUserId: "u1",
        categoryTemplateId: "tpl_remote",
        categoryTemplateNames: ["交通", "住宿"],
      }),
    ).toBeNull();
    expect(
      useFinanceStore
        .getState()
        .ledgerCategories.filter(
          (c) => c.ledger_id === "led_names" && c.is_deleted !== 1,
        )
        .map((c) => c.name),
    ).toEqual(["交通", "住宿"]);
  });

  it("FR-006: deleting template leaves applied ledger categories unchanged", () => {
    useFinanceStore.getState().importState(
      baseState({
        ledgerCategoryTemplates: [
          {
            id: "tpl_x",
            name: "X",
            names: ["A", "B"],
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      }),
    );
    useFinanceStore.getState().saveLedger(
      {
        id: "led_x",
        name: "X",
        start_date: "2026-01-01",
        end_date: null,
        note: null,
        status: "open",
        owner_user_id: "u1",
        sharing_paused: 0,
        sharing_paused_at: null,
        is_deleted: 0,
      },
      { ownerUserId: "u1", categoryTemplateId: "tpl_x" },
    );
    const before = useFinanceStore
      .getState()
      .ledgerCategories.filter((c) => c.ledger_id === "led_x");
    useFinanceStore.getState().deleteLedgerCategoryTemplate("tpl_x");
    const after = useFinanceStore
      .getState()
      .ledgerCategories.filter((c) => c.ledger_id === "led_x");
    expect(after).toEqual(before);
  });

  it("FR-007: same template on two ledgers yields disjoint category ids", () => {
    useFinanceStore.getState().importState(
      baseState({
        ledgerCategoryTemplates: [
          {
            id: "tpl_y",
            name: "Y",
            names: ["餐飲", "交通"],
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      }),
    );
    const mk = (id: string) => ({
      id,
      name: id,
      start_date: "2026-01-01",
      end_date: null,
      note: null,
      status: "open" as const,
      owner_user_id: "u1",
      sharing_paused: 0 as const,
      sharing_paused_at: null,
      is_deleted: 0 as const,
    });
    useFinanceStore.getState().saveLedger(mk("led_a"), {
      ownerUserId: "u1",
      categoryTemplateId: "tpl_y",
    });
    useFinanceStore.getState().saveLedger(mk("led_b"), {
      ownerUserId: "u1",
      categoryTemplateId: "tpl_y",
    });
    const idsA = useFinanceStore
      .getState()
      .ledgerCategories.filter((c) => c.ledger_id === "led_a")
      .map((c) => c.id);
    const idsB = useFinanceStore
      .getState()
      .ledgerCategories.filter((c) => c.ledger_id === "led_b")
      .map((c) => c.id);
    expect(idsA.length).toBe(2);
    expect(idsB.length).toBe(2);
    expect(idsA.some((id) => idsB.includes(id))).toBe(false);
  });
});

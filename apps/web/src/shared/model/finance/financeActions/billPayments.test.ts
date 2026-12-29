import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { getTanksWithBalances } from "@/shared/model/finance/projections";
import { useFinanceStore } from "@/shared/model/finance/store";
import type {
  FundingLocation,
  Transaction,
} from "@/shared/model/finance/types";

const seedTx: Transaction = {
  id: "seed",
  date: "2026-01-01",
  category_id: "c1",
  source_funding_id: "f1",
  dest_funding_id: null,
  amount: 1000,
  currency: "TWD",
  exchange_rate: 1,
  description: null,
  kind: "cash",
  updated_at: 1,
  is_deleted: 0,
  position_id: null,
};

describe("billPayments actions", () => {
  beforeEach(() => {
    useFinanceStore.setState(DEFAULT_STATE);
  });

  it("saveBillPayment should deduct balance and add payment", () => {
    const funding: FundingLocation = {
      id: "f1",
      name: "Cash",
      kind: "cash",
      bank_id: null,
      balance: 1000,
      currency: "TWD",
      can_pay: 1,
      updated_at: 0,
      is_deleted: 0,
    };
    useFinanceStore.setState({
      ...DEFAULT_STATE,
      fundingLocations: [funding],
      transactions: [seedTx],
      bankBillPayments: [],
    });

    const err = useFinanceStore.getState().saveBillPayment({
      id: "p1",
      user_id: "u1",
      bank_id: "b1",
      bill_year_month: "2026-08",
      amount: 200,
      currency: "TWD",
      debit_funding_id: "f1",
      note: "test",
    });

    expect(err).toBeNull();
    const state = useFinanceStore.getState();
    expect(state.fundingLocations[0].balance).toBe(800);
    expect(state.bankBillPayments).toHaveLength(1);
    expect(state.bankBillPayments[0].amount).toBe(200);
    expect(state.bankBillPayments[0].is_deleted).toBe(0);

    expect(
      getTanksWithBalances(state).find((t) => t.id === "f1")?.balance,
    ).toBe(800);
  });

  it("saveBillPayment should fail if amount <= 0", () => {
    const err = useFinanceStore.getState().saveBillPayment({
      id: "p1",
      user_id: "u1",
      bank_id: "b1",
      bill_year_month: "2026-08",
      amount: 0,
      currency: "TWD",
      debit_funding_id: "f1",
    });
    expect(err).toBe("繳費金額必須大於 0");
  });

  it("saveBillPayment should fail if funding not found or is_deleted", () => {
    const funding: FundingLocation = {
      id: "f1",
      name: "Cash",
      kind: "cash",
      bank_id: null,
      balance: 1000,
      currency: "TWD",
      can_pay: 1,
      updated_at: 0,
      is_deleted: 1,
    };
    useFinanceStore.setState({
      ...DEFAULT_STATE,
      fundingLocations: [funding],
    });

    const err = useFinanceStore.getState().saveBillPayment({
      id: "p1",
      user_id: "u1",
      bank_id: "b1",
      bill_year_month: "2026-08",
      amount: 200,
      currency: "TWD",
      debit_funding_id: "f1",
    });
    expect(err).toBe("扣款來源不存在或已刪除");
  });

  it("saveBillPayment should reject credit_card funding as debit source", () => {
    const funding: FundingLocation = {
      id: "card-1",
      name: "Credit Card",
      kind: "credit_card",
      bank_id: "b1",
      balance: -500,
      currency: "TWD",
      can_pay: 1,
      updated_at: 0,
      is_deleted: 0,
    };
    useFinanceStore.setState({
      ...DEFAULT_STATE,
      fundingLocations: [funding],
      bankBillPayments: [],
    });

    const err = useFinanceStore.getState().saveBillPayment({
      id: "p1",
      user_id: "u1",
      bank_id: "b1",
      bill_year_month: "2026-08",
      amount: 200,
      currency: "TWD",
      debit_funding_id: "card-1",
    });

    expect(err).toBe("不可使用信用卡作為扣款來源");
    const state = useFinanceStore.getState();
    expect(state.bankBillPayments).toHaveLength(0);
    expect(state.fundingLocations[0].balance).toBe(-500);
  });

  it("saveBillPayment seeds debit funding from RQ when store is empty", () => {
    const fundingSeed: FundingLocation = {
      id: "f-rq",
      name: "Cash",
      kind: "cash",
      bank_id: null,
      balance: 1000,
      currency: "TWD",
      can_pay: 1,
      updated_at: 0,
      is_deleted: 0,
    };
    useFinanceStore.setState({
      ...DEFAULT_STATE,
      fundingLocations: [],
      transactions: [seedTx],
      bankBillPayments: [],
    });

    const missing = useFinanceStore.getState().saveBillPayment({
      id: "p1",
      user_id: "u1",
      bank_id: "b1",
      bill_year_month: "2026-08",
      amount: 200,
      currency: "TWD",
      debit_funding_id: "f-rq",
    });
    expect(missing).toBe("扣款來源不存在或已刪除");

    const err = useFinanceStore.getState().saveBillPayment(
      {
        id: "p1",
        user_id: "u1",
        bank_id: "b1",
        bill_year_month: "2026-08",
        amount: 200,
        currency: "TWD",
        debit_funding_id: "f-rq",
      },
      fundingSeed,
    );
    expect(err).toBeNull();
    const state = useFinanceStore.getState();
    expect(state.bankBillPayments).toHaveLength(1);
    expect(state.fundingLocations.find((f) => f.id === "f-rq")?.balance).toBe(
      800,
    );
  });

  it("deleteBillPayment should logical delete and restore balance", () => {
    const funding: FundingLocation = {
      id: "f1",
      name: "Cash",
      kind: "cash",
      bank_id: null,
      balance: 800,
      currency: "TWD",
      can_pay: 1,
      updated_at: 0,
      is_deleted: 0,
    };
    useFinanceStore.setState({
      ...DEFAULT_STATE,
      fundingLocations: [funding],
      transactions: [seedTx],
      bankBillPayments: [
        {
          id: "p1",
          user_id: "u1",
          bank_id: "b1",
          bill_year_month: "2026-08",
          amount: 200,
          currency: "TWD",
          debit_funding_id: "f1",
          paid_at: 100,
          updated_at: 100,
          is_deleted: 0,
        },
      ],
    });

    useFinanceStore.getState().deleteBillPayment("p1");

    const state = useFinanceStore.getState();
    expect(state.bankBillPayments[0].is_deleted).toBe(1);
    expect(state.fundingLocations[0].balance).toBe(1000);
  });

  it("deleteBillPayment seeds from RQ row when store is empty", () => {
    const funding: FundingLocation = {
      id: "f1",
      name: "Cash",
      kind: "cash",
      bank_id: null,
      balance: 800,
      currency: "TWD",
      can_pay: 1,
      updated_at: 0,
      is_deleted: 0,
    };
    const seed = {
      id: "p-rq",
      user_id: "u1",
      bank_id: "b1",
      bill_year_month: "2026-08",
      amount: 200,
      currency: "TWD" as const,
      debit_funding_id: "f1",
      paid_at: 100,
      updated_at: 100,
      is_deleted: 0 as const,
    };
    useFinanceStore.setState({
      ...DEFAULT_STATE,
      fundingLocations: [funding],
      transactions: [seedTx],
      bankBillPayments: [],
    });

    useFinanceStore.getState().deleteBillPayment("p-rq");
    expect(useFinanceStore.getState().bankBillPayments).toHaveLength(0);

    useFinanceStore.getState().deleteBillPayment("p-rq", seed);
    const state = useFinanceStore.getState();
    expect(state.bankBillPayments).toHaveLength(1);
    expect(state.bankBillPayments[0].is_deleted).toBe(1);
    expect(state.fundingLocations[0].balance).toBe(1000);
  });
});

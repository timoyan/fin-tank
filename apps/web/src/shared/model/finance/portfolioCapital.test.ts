import { describe, expect, it, vi } from "vitest";
import { createFinanceActions } from "@/shared/model/finance/financeActions";
import type {
  FinanceStore,
  StoreGet,
  StoreSet,
} from "@/shared/model/finance/financeActions/types";
import { INITIAL_STATE } from "@/shared/model/finance/persistMerge";
import type { SystemState } from "@/shared/model/finance/types";

vi.mock("@/shared/sync/syncOnWrite", () => ({
  requestSyncOnWrite: vi.fn(),
}));

function createTestStore(overrides: Partial<SystemState>) {
  let state: FinanceStore;
  const set: StoreSet = (partial) => {
    const next = typeof partial === "function" ? partial(state) : partial;
    state = { ...state, ...next };
  };
  const get: StoreGet = () => state;
  const actions = createFinanceActions(set, get);
  state = {
    ...INITIAL_STATE,
    ...overrides,
    ...actions,
  };
  return { get, actions };
}

describe("portfolio capital actions", () => {
  it("contribute withdraw and period pnl by equity weight", () => {
    const { get, actions } = createTestStore({
      portfolioMembers: [
        {
          book_id: "b1",
          user_id: "u1",
          role: "owner" as const,
          nickname: "A",
          updated_at: 1,
        },
        {
          book_id: "b1",
          user_id: "u2",
          role: "editor" as const,
          nickname: "B",
          updated_at: 1,
        },
      ],
      portfolioCapitalEvents: [],
    });

    expect(
      actions.portfolioCapitalContribute({
        bookId: "b1",
        memberUserId: "u1",
        amount: 100,
        date: "2025-01-01",
      }),
    ).toBeNull();
    expect(
      actions.portfolioCapitalContribute({
        bookId: "b1",
        memberUserId: "u2",
        amount: 300,
        date: "2025-01-01",
      }),
    ).toBeNull();
    expect(get().portfolioCapitalEvents).toHaveLength(2);

    expect(
      actions.portfolioCapitalPeriodPnl({
        bookId: "b1",
        totalAmount: 40,
        date: "2025-01-02",
        note: "區段獲利",
      }),
    ).toBeNull();
    const pnls = get().portfolioCapitalEvents.filter((e) => e.kind === "pnl");
    expect(pnls).toHaveLength(2);
    const a = pnls.find((e) => e.member_user_id === "u1");
    const b = pnls.find((e) => e.member_user_id === "u2");
    expect(a?.amount).toBe(10);
    expect(b?.amount).toBe(30);
  });

  it("period pnl uses RQ-merged member seeds when slim store is empty", () => {
    const { get, actions } = createTestStore({
      portfolioMembers: [],
      portfolioParticipants: [],
      portfolioCapitalEvents: [],
    });

    expect(
      actions.portfolioCapitalPeriodPnl({
        bookId: "b1",
        totalAmount: 40,
        date: "2025-01-02",
        members: [
          {
            book_id: "b1",
            user_id: "u1",
            role: "owner",
            nickname: "A",
            updated_at: 1,
          },
          {
            book_id: "b1",
            user_id: "u2",
            role: "editor",
            nickname: "B",
            updated_at: 1,
          },
        ],
        capitalEvents: [
          {
            id: "e1",
            book_id: "b1",
            kind: "contribute",
            member_user_id: "u1",
            participant_id: null,
            amount: 100,
            currency: "TWD",
            note: null,
            created_by: null,
            date: "2025-01-01",
            updated_at: 1,
            is_deleted: 0,
          },
          {
            id: "e2",
            book_id: "b1",
            kind: "contribute",
            member_user_id: "u2",
            participant_id: null,
            amount: 300,
            currency: "TWD",
            note: null,
            created_by: null,
            date: "2025-01-01",
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      }),
    ).toBeNull();
    const pnls = get().portfolioCapitalEvents.filter((e) => e.kind === "pnl");
    expect(pnls).toHaveLength(2);
    expect(pnls.find((e) => e.member_user_id === "u1")?.amount).toBe(10);
    expect(pnls.find((e) => e.member_user_id === "u2")?.amount).toBe(30);
  });
});

import {
  cleanup,
  render as rtlRender,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ScheduleWorkspace from "@/features/manage-schedules/ui/ScheduleWorkspace";
import { normalizeSchedule } from "@/shared/model/finance/scheduleNormalize";
import { useFinanceStore } from "@/shared/model/finance/store";
import { DEFAULT_TANK_TYPES } from "@/shared/model/finance/tankTypes";
import type { SystemState } from "@/shared/model/finance/types";
import { createQueryClientWrapper } from "@/test/withQueryClient";

/** Domain hooks need a QueryClient; no AppProvider → reads stay disabled. */
const render = (ui: ReactElement) =>
  rtlRender(ui, { wrapper: createQueryClientWrapper() });

function baseState(patch: Partial<SystemState> = {}): SystemState {
  return {
    banks: [],
    fundingLocations: [
      {
        id: "t1",
        name: "活存",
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
    groups: [
      { id: "group_expense", name: "固定支出", updated_at: 0, is_deleted: 0 },
    ],
    categories: [
      {
        id: "c1",
        group_id: "group_expense",
        name: "手機",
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

const cashRule = (
  patch: Partial<ReturnType<typeof normalizeSchedule>> &
    Pick<ReturnType<typeof normalizeSchedule>, "id" | "name">,
) =>
  normalizeSchedule({
    kind: "cash",
    amount: -800,
    frequency: "monthly",
    dayOfMonth: 15,
    startDate: "2025-01-01",
    source_funding_id: "t1",
    category_id: "c1",
    rule_model: "v2",
    is_paused: 0,
    updated_at: 1,
    is_deleted: 0,
    ...patch,
  });

describe("ScheduleWorkspace FR-001c", () => {
  beforeEach(() => {
    useFinanceStore.getState().importState(baseState());
  });

  afterEach(() => {
    cleanup();
  });

  it("idle right column shows calendar only without placeholder or create CTA", () => {
    render(<ScheduleWorkspace />);

    expect(
      screen.getByText("顯示進行中的排程日期 · 點選項目可編輯"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("請從左側選擇一條排程，或新建規則。"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "＋ 新建排程" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "編輯排程" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("schedule-edit-form")).not.toBeInTheDocument();
  });

  it("creating opens new schedule form with title", async () => {
    render(<ScheduleWorkspace creating />);

    await waitFor(() => {
      expect(screen.getByTestId("schedule-edit-form")).toBeInTheDocument();
    });
    expect(
      screen.getByRole("heading", { name: "新增排程" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "＋ 新建排程" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("顯示進行中的排程日期 · 點選項目可編輯"),
    ).not.toBeInTheDocument();
  });

  it("switching from creating to list select opens edit form", async () => {
    const rule = cashRule({ id: "s-v2", name: "手機費" });
    useFinanceStore.getState().importState(baseState({ schedules: [rule] }));

    const { rerender } = render(<ScheduleWorkspace creating />);

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "新增排程" }),
      ).toBeInTheDocument();
    });

    rerender(<ScheduleWorkspace selectedId="s-v2" creating={false} />);

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "編輯排程" }),
      ).toBeInTheDocument();
    });
    expect(screen.getByDisplayValue("手機費")).toBeInTheDocument();
  });

  it("opens edit form prefilled when a v2 rule is selected", async () => {
    const rule = cashRule({ id: "s-v2", name: "手機費" });
    useFinanceStore.getState().importState(baseState({ schedules: [rule] }));

    render(<ScheduleWorkspace selectedId="s-v2" />);

    await waitFor(() => {
      expect(screen.getByTestId("schedule-edit-form")).toBeInTheDocument();
    });
    expect(
      screen.getByRole("heading", { name: "編輯排程" }),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue("手機費")).toBeInTheDocument();
    expect(
      screen.queryByText("顯示進行中的排程日期 · 點選項目可編輯"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "編輯" }),
    ).not.toBeInTheDocument();
  });

  it("opens rebuild form when legacy rule is selected via rebuildFromId", async () => {
    const rule = normalizeSchedule({
      id: "s-old",
      name: "舊規則",
      kind: "cash",
      amount: -100,
      frequency: "monthly",
      dayOfMonth: 1,
      startDate: "2024-01-01",
      source_funding_id: "t1",
      category_id: "c1",
      updated_at: 1,
      is_deleted: 0,
    });
    expect(rule.rule_model).toBe("legacy");
    useFinanceStore.getState().importState(baseState({ schedules: [rule] }));

    render(<ScheduleWorkspace rebuildFromId="s-old" />);

    await waitFor(() => {
      expect(screen.getByTestId("schedule-edit-form")).toBeInTheDocument();
    });
    expect(
      screen.getByRole("heading", { name: "重建為新規則" }),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue("舊規則")).toBeInTheDocument();
  });

  it("keeps is_paused when saving an edit", async () => {
    const user = userEvent.setup();
    const rule = cashRule({
      id: "s-paused",
      name: "已暫停規則",
      amount: -50,
      dayOfMonth: 5,
      is_paused: 1,
    });
    useFinanceStore.getState().importState(baseState({ schedules: [rule] }));

    render(<ScheduleWorkspace selectedId="s-paused" />);

    await waitFor(() => {
      expect(screen.getByDisplayValue("已暫停規則")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "儲存排程" }));

    const saved = useFinanceStore
      .getState()
      .schedules.find((s) => s.id === "s-paused");
    expect(saved?.is_paused).toBe(1);
    expect(saved?.name).toBe("已暫停規則");
    expect(screen.getByTestId("schedule-edit-form")).toBeInTheDocument();
  });

  it("cancel clears selection via onClose", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const rule = cashRule({ id: "s-v2", name: "手機費" });
    useFinanceStore.getState().importState(baseState({ schedules: [rule] }));

    render(<ScheduleWorkspace selectedId="s-v2" onClose={onClose} />);

    await waitFor(() => {
      expect(screen.getByTestId("schedule-edit-form")).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: "取消" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("requires confirm before delete; cancel leaves rule intact", async () => {
    const user = userEvent.setup();
    const onDeleted = vi.fn();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    const rule = cashRule({
      id: "s-del",
      name: "待刪規則",
      amount: -10,
      dayOfMonth: 1,
    });
    useFinanceStore.getState().importState(baseState({ schedules: [rule] }));

    render(<ScheduleWorkspace selectedId="s-del" onDeleted={onDeleted} />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "刪除" })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: "刪除" }));
    expect(confirmSpy).toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
    expect(
      useFinanceStore.getState().schedules.find((s) => s.id === "s-del")
        ?.is_deleted,
    ).toBe(0);

    confirmSpy.mockReturnValue(true);
    await user.click(screen.getByRole("button", { name: "刪除" }));
    expect(onDeleted).toHaveBeenCalled();
    expect(
      useFinanceStore.getState().schedules.find((s) => s.id === "s-del")
        ?.is_deleted,
    ).toBe(1);

    confirmSpy.mockRestore();
  });
});

import {
  cleanup,
  render as rtlRender,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ScheduleRulesPanel from "@/features/manage-schedules/ui/ScheduleRulesPanel";
import { normalizeSchedule } from "@/shared/model/finance/scheduleNormalize";
import { useFinanceStore } from "@/shared/model/finance/store";
import { DEFAULT_TANK_TYPES } from "@/shared/model/finance/tankTypes";
import type { SystemState } from "@/shared/model/finance/types";
import { createQueryClientWrapper } from "@/test/withQueryClient";

/** Domain hooks need a QueryClient; no AppProvider → reads stay disabled. */
const render = (ui: ReactElement) =>
  rtlRender(ui, { wrapper: createQueryClientWrapper() });

vi.mock("@/shared/model/finance/scheduleTime", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/shared/model/finance/scheduleTime")
    >();
  return {
    ...actual,
    todayLocalYmd: () => "2026-08-14",
  };
});

beforeEach(() => {
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = vi.fn();
  }
});

afterEach(() => {
  cleanup();
});

function baseState(patch: Partial<SystemState> = {}): SystemState {
  return {
    banks: [],
    fundingLocations: [],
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

describe("ScheduleRulesPanel legacy dismiss", () => {
  beforeEach(() => {
    useFinanceStore.getState().importState(baseState());
  });

  it("dismisses legacy pending rule without confirm and removes from list", async () => {
    const user = userEvent.setup();
    const onDismissLegacy = vi.fn();
    const confirmSpy = vi.spyOn(window, "confirm");
    const legacy = normalizeSchedule({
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
    expect(legacy.rule_model).toBe("legacy");
    useFinanceStore.getState().importState(baseState({ schedules: [legacy] }));

    render(
      <ScheduleRulesPanel
        rebuildFromId="s-old"
        onDismissLegacy={onDismissLegacy}
      />,
    );

    expect(screen.getByTestId("legacy-schedule-s-old")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "忽略" }));

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(onDismissLegacy).toHaveBeenCalledWith("s-old");
    await waitFor(() => {
      expect(
        screen.queryByTestId("legacy-schedule-s-old"),
      ).not.toBeInTheDocument();
    });
    const saved = useFinanceStore
      .getState()
      .schedules.find((s) => s.id === "s-old");
    expect(saved?.legacy_status).toBe("dismissed");
    expect(saved?.rule_model).toBe("legacy");

    confirmSpy.mockRestore();
  });
});

describe("ScheduleRulesPanel list scroll", () => {
  beforeEach(() => {
    useFinanceStore.getState().importState(baseState());
  });

  it("scrolls selected v2 schedule into view when selectedId changes", () => {
    const scrollSpy = vi.spyOn(Element.prototype, "scrollIntoView");
    const rules = Array.from({ length: 12 }, (_, i) =>
      normalizeSchedule({
        id: `s-${i}`,
        name: `排程 ${i}`,
        kind: "cash",
        amount: -100,
        frequency: "monthly",
        dayOfMonth: ((i % 28) + 1) as number,
        startDate: "2026-01-01",
        source_funding_id: "t1",
        category_id: "c1",
        rule_model: "v2",
        is_paused: 0,
        updated_at: i,
        is_deleted: 0,
      }),
    );
    useFinanceStore.getState().importState(baseState({ schedules: rules }));

    const { rerender } = render(<ScheduleRulesPanel selectedId={null} />);
    scrollSpy.mockClear();

    rerender(<ScheduleRulesPanel selectedId="s-11" />);

    const target = document.querySelector('[data-schedule-id="s-11"]');
    expect(target).toBeTruthy();
    expect(scrollSpy).toHaveBeenCalledWith({
      block: "nearest",
      behavior: "smooth",
    });
    expect(scrollSpy.mock.instances[0]).toBe(target);
    scrollSpy.mockRestore();
  });
});

describe("ScheduleRulesPanel list order", () => {
  beforeEach(() => {
    useFinanceStore.getState().importState(baseState());
  });

  it("sorts v2 schedules by next occurrence date ascending", () => {
    const later = normalizeSchedule({
      id: "s-late",
      name: "較晚排程",
      kind: "cash",
      amount: -100,
      frequency: "monthly",
      dayOfMonth: 25,
      startDate: "2026-01-01",
      source_funding_id: "t1",
      category_id: "c1",
      rule_model: "v2",
      is_paused: 0,
      updated_at: 1,
      is_deleted: 0,
    });
    const earlier = normalizeSchedule({
      id: "s-early",
      name: "較早排程",
      kind: "cash",
      amount: -50,
      frequency: "monthly",
      dayOfMonth: 15,
      startDate: "2026-01-01",
      source_funding_id: "t1",
      category_id: "c1",
      rule_model: "v2",
      is_paused: 0,
      updated_at: 1,
      is_deleted: 0,
    });
    useFinanceStore
      .getState()
      .importState(baseState({ schedules: [later, earlier] }));

    render(<ScheduleRulesPanel />);

    const body = document.body.textContent ?? "";
    expect(body.indexOf("較早排程")).toBeLessThan(body.indexOf("較晚排程"));
    expect(screen.getByText(/下期 2026-08-15/)).toBeInTheDocument();
    expect(screen.getByText(/下期 2026-08-25/)).toBeInTheDocument();
  });
});

import {
  act,
  cleanup,
  render as rtlRender,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, type ReactElement, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFinanceStore } from "@/shared/model/finance/store";
import { DEFAULT_TANK_TYPES } from "@/shared/model/finance/tankTypes";
import type { SystemState } from "@/shared/model/finance/types";
import { createQueryClientWrapper } from "@/test/withQueryClient";
import { BanksPanel, type BanksPanelHandle } from "./BanksPanel";
import type { ActiveFormSlot } from "./formDiscard";

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: vi.fn(),
  },
}));

const render = (ui: ReactElement) =>
  rtlRender(ui, { wrapper: createQueryClientWrapper() });

function baseState(patch: Partial<SystemState> = {}): SystemState {
  return {
    banks: [
      {
        id: "b-active",
        name: "玉山銀行",
        typical_statement_day: 15,
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "b-deleted",
        name: "已刪除銀行",
        typical_statement_day: 10,
        updated_at: 1,
        is_deleted: 1,
      },
    ],
    fundingLocations: [
      {
        id: "f-active-acc",
        name: "薪轉活存",
        kind: "bank_account",
        bank_id: "b-active",
        balance: 1000,
        currency: "TWD",
        can_pay: 1,
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "f-deleted-acc",
        name: "已停用帳戶",
        kind: "bank_account",
        bank_id: "b-active",
        balance: 0,
        currency: "TWD",
        can_pay: 1,
        updated_at: 1,
        is_deleted: 1,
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
    rates: {
      rates: { TWD: 1.0 },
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

function PanelHarness({
  panelRef,
  dirtyCheckers,
}: {
  panelRef: ReturnType<typeof createRef<BanksPanelHandle>>;
  dirtyCheckers: Partial<Record<"bank" | "child", () => boolean>>;
}) {
  const [activeFormSlot, setActiveFormSlot] = useState<ActiveFormSlot>(null);
  return (
    <BanksPanel
      ref={panelRef}
      activeFormSlot={activeFormSlot}
      requestFormSlot={(slot) => {
        setActiveFormSlot(slot);
        return true;
      }}
      clearFormSlot={() => setActiveFormSlot(null)}
      registerDirtyChecker={(slot, fn) => {
        dirtyCheckers[slot] = fn;
      }}
    />
  );
}

function renderPanel() {
  const panelRef = createRef<BanksPanelHandle>();
  const dirtyCheckers: Partial<Record<"bank" | "child", () => boolean>> = {};

  render(<PanelHarness panelRef={panelRef} dirtyCheckers={dirtyCheckers} />);
  return { panelRef, dirtyCheckers };
}

describe("BanksPanel", () => {
  beforeEach(() => {
    useFinanceStore.getState().importState(baseState());
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders active banks and child funding locations while excluding deleted ones", () => {
    renderPanel();

    expect(screen.getByText("玉山銀行")).toBeInTheDocument();
    expect(screen.getByText(/約每月 15 日出帳/)).toBeInTheDocument();
    expect(screen.getByText(/薪轉活存/)).toBeInTheDocument();
    expect(screen.queryByText("已刪除銀行")).not.toBeInTheDocument();
    expect(screen.queryByText(/已停用帳戶/)).not.toBeInTheDocument();
  });

  it("validates bank name and statement day before calling saveBank", async () => {
    const user = userEvent.setup();
    const saveBankSpy = vi.spyOn(useFinanceStore.getState(), "saveBank");
    const { panelRef } = renderPanel();

    act(() => {
      panelRef.current?.openCreateBank();
    });

    const nameInput = await screen.findByLabelText("銀行名稱");
    const dayInput = screen.getByLabelText("大概出帳日");
    const submitBtn = screen.getByRole("button", { name: "建立銀行" });

    // Empty name should not call saveBank
    await user.click(submitBtn);
    expect(saveBankSpy).not.toHaveBeenCalled();

    // Invalid statement day: 0
    await user.type(nameInput, "國泰世華");
    await user.type(dayInput, "0");
    await user.click(submitBtn);
    expect(screen.getByText("大概出帳日須為 1–31 或留空")).toBeInTheDocument();
    expect(saveBankSpy).not.toHaveBeenCalled();

    // Invalid statement day: 32
    await user.clear(dayInput);
    await user.type(dayInput, "32");
    await user.click(submitBtn);
    expect(screen.getByText("大概出帳日須為 1–31 或留空")).toBeInTheDocument();
    expect(saveBankSpy).not.toHaveBeenCalled();

    // Valid input calls saveBank
    await user.clear(dayInput);
    await user.type(dayInput, "20");
    await user.click(submitBtn);

    await waitFor(() => {
      expect(saveBankSpy).toHaveBeenCalledTimes(1);
    });
    expect(saveBankSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "國泰世華",
        typical_statement_day: 20,
        is_deleted: 0,
      }),
    );
  });

  it("validates credit card last4 input before calling saveFundingLocation", async () => {
    const user = userEvent.setup();
    const saveLocSpy = vi.spyOn(
      useFinanceStore.getState(),
      "saveFundingLocation",
    );
    const { panelRef } = renderPanel();

    act(() => {
      panelRef.current?.openCreateChild();
    });

    await screen.findByTestId("funding-form-child");

    // Select bank
    const bankTrigger = screen.getByRole("combobox", { name: "選擇銀行" });
    await user.click(bankTrigger);
    await user.click(await screen.findByRole("option", { name: "玉山銀行" }));

    // Select credit_card kind
    const kindTrigger = screen.getByRole("combobox", { name: "帳號類型" });
    await user.click(kindTrigger);
    await user.click(await screen.findByRole("option", { name: "信用卡" }));

    const nameInput = screen.getByLabelText("帳號或信用卡名稱");
    const last4Input = await screen.findByLabelText("卡號末四碼");
    const submitBtn = screen.getByRole("button", { name: "新增" });

    await user.type(nameInput, "UBear 卡");
    await user.type(last4Input, "12");
    await user.click(submitBtn);

    expect(screen.getByText("卡號末四碼須為 4 位數字")).toBeInTheDocument();
    expect(saveLocSpy).not.toHaveBeenCalled();

    await user.clear(last4Input);
    await user.type(last4Input, "1234");
    await user.click(submitBtn);

    await waitFor(() => {
      expect(saveLocSpy).toHaveBeenCalledTimes(1);
    });
    expect(saveLocSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "UBear 卡",
        kind: "credit_card",
        bank_id: "b-active",
        currency: "TWD",
        card_last4: "1234",
        is_deleted: 0,
      }),
    );
  });

  it("reports bank form dirty state via registerDirtyChecker", async () => {
    const user = userEvent.setup();
    const { panelRef, dirtyCheckers } = renderPanel();

    act(() => {
      panelRef.current?.openCreateBank();
    });

    const nameInput = await screen.findByLabelText("銀行名稱");
    expect(dirtyCheckers.bank?.()).toBe(false);

    await user.type(nameInput, "台新銀行");
    expect(dirtyCheckers.bank?.()).toBe(true);
  });
});

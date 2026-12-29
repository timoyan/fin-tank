import {
  cleanup,
  render as rtlRender,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TankTypeManager from "@/features/manage-tank-types/ui/TankTypeManager";
import { AppProvider } from "@/shared/model/appContext";
import { useFinanceStore } from "@/shared/model/finance/store";
import { DEFAULT_TANK_TYPES } from "@/shared/model/finance/tankTypes";
import type { SystemState } from "@/shared/model/finance/types";
import { createQueryClientWrapper } from "@/test/withQueryClient";

const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

/** Catalog hooks need a QueryClient; no AppProvider → reads stay disabled. */
const render = (ui: ReactElement) =>
  rtlRender(ui, { wrapper: createQueryClientWrapper() });

const signedInApp = {
  isTouch: false,
  isMobile: false,
  isOnline: true,
  wsLive: false,
  syncStatus: "synced" as const,
  triggerSync: vi.fn(),
  user: { id: "u1", email: "a@b.com", nickname: "A" },
  logout: vi.fn(async () => {}),
};

const renderSignedIn = (ui: ReactElement) =>
  rtlRender(<AppProvider value={signedInApp}>{ui}</AppProvider>, {
    wrapper: createQueryClientWrapper(),
  });

// Mock confirm dialog
const originalConfirm = globalThis.confirm;

function baseState(patch: Partial<SystemState> = {}): SystemState {
  return {
    banks: [],
    fundingLocations: [
      {
        id: "t1",
        name: "活存",
        kind: "cash", // Uses DEFAULT_TANK_TYPES[0].id
        bank_id: null,
        balance: 0,
        currency: "TWD",
        can_pay: 1,
        updated_at: 0,
        is_deleted: 0,
      },
    ],
    tankTypes: DEFAULT_TANK_TYPES.map((d) => ({ ...d })), // cash, credit_card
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

describe("TankTypeManager", () => {
  beforeEach(() => {
    useFinanceStore.getState().importState(baseState());
    globalThis.confirm = vi.fn(() => true);
  });

  afterEach(() => {
    cleanup();
    globalThis.confirm = originalConfirm;
  });

  it("renders existing tank types", () => {
    render(<TankTypeManager />);
    expect(screen.getByText(/現金水箱/)).toBeInTheDocument();
    expect(screen.getByText(/信用卡水箱/)).toBeInTheDocument();
  });

  it("adds a new tank type", async () => {
    const user = userEvent.setup();
    render(<TankTypeManager />);

    // Click "新增類型"
    const addBtn = screen.getByText("➕ 新增類型");
    await user.click(addBtn);

    // Fill form
    const idInput = screen.getByPlaceholderText("例如 payroll_account");
    const nameInput = screen.getByLabelText("顯示名稱", { exact: false });

    await user.type(idInput, "custom_type");
    await user.type(nameInput, "自訂類型");

    // Submit
    const submitBtn = screen.getByRole("button", { name: "新增" });
    await user.click(submitBtn);

    // Verify it's added
    await waitFor(() => {
      const types = useFinanceStore.getState().tankTypes;
      expect(types.find((t) => t.id === "custom_type")).toBeDefined();
      expect(types.find((t) => t.id === "custom_type")?.name).toBe("自訂類型");
    });
  });

  it("edits an existing tank type", async () => {
    const user = userEvent.setup();
    render(<TankTypeManager />);

    // Find the edit button for "信用卡" (credit_card)
    // The edit button has accessible label 編輯類型
    const editButtons = screen.getAllByRole("button", { name: "編輯類型" });
    // Assuming credit_card is the second one
    await user.click(editButtons[1]);

    // The name input should have value "信用卡"
    const nameInputs = screen.getAllByRole("textbox");
    // The first textbox is now the edit name input
    const editNameInput = nameInputs[0];
    await user.clear(editNameInput);
    await user.type(editNameInput, "修改後的信用卡");

    // Click Save
    const saveBtn = screen.getByRole("button", { name: "✅ 儲存" });
    await user.click(saveBtn);

    // Verify
    await waitFor(() => {
      const types = useFinanceStore.getState().tankTypes;
      expect(types.find((t) => t.id === "credit_card")?.name).toBe(
        "修改後的信用卡",
      );
    });
  });

  it("prevents deletion if the type is currently in use", async () => {
    const user = userEvent.setup();
    render(<TankTypeManager />);

    // "cash" (現金帳戶) is used by "t1" in our baseState mock
    const deleteButtons = screen.getAllByRole("button", { name: /🗑️/ });

    // The delete button for "cash" should be disabled
    expect(deleteButtons[0]).toBeDisabled();
    expect(deleteButtons[0]).toHaveAttribute("title", "仍有 1 個水箱使用中");

    // The delete button for "credit_card" should be enabled (since no tank uses it)
    expect(deleteButtons[1]).not.toBeDisabled();

    // Click delete on "credit_card"
    await user.click(deleteButtons[1]);

    await waitFor(() => {
      const types = useFinanceStore.getState().tankTypes;
      expect(types.find((t) => t.id === "credit_card")?.is_deleted).toBe(1);
    });
  });
});

describe("TankTypeManager catalog read path (100)", () => {
  beforeEach(() => {
    useFinanceStore.getState().importState(baseState());
    get.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("issues no catalog request while logged out", () => {
    render(<TankTypeManager />);
    expect(get).not.toHaveBeenCalled();
    expect(screen.getByText(/現金水箱/)).toBeInTheDocument();
  });

  it("renders a server-only tank type once /api/tank-types resolves", async () => {
    get.mockImplementation((path: unknown) => {
      if (String(path) === "tank-types") {
        return {
          json: () =>
            Promise.resolve({
              tankTypes: [
                {
                  id: "payroll",
                  name: "薪轉帳戶",
                  classification: "asset",
                  can_payoff: 0,
                  can_use_for_investment: 1,
                  updated_at: 99,
                  is_deleted: 0,
                },
              ],
            }),
        };
      }
      return { json: () => Promise.resolve({ fundingLocations: [] }) };
    });

    renderSignedIn(<TankTypeManager />);

    await waitFor(() =>
      expect(screen.getByText(/薪轉帳戶/)).toBeInTheDocument(),
    );
    expect(screen.getByText(/現金水箱/)).toBeInTheDocument();
  });

  it("shows the load error and keeps store types when the read fails", async () => {
    get.mockImplementation(() => ({
      json: () => Promise.reject(new Error("boom")),
    }));

    renderSignedIn(<TankTypeManager />);

    await waitFor(() =>
      expect(screen.getByText("無法載入水箱類型")).toBeInTheDocument(),
    );
    expect(screen.getByText(/現金水箱/)).toBeInTheDocument();
  });
});

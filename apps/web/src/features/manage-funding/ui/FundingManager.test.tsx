import {
  act,
  cleanup,
  fireEvent,
  render as rtlRender,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FundingManager } from "@/features/manage-funding";
import { useFinanceStore } from "@/shared/model/finance/financeStore";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { createQueryClientWrapper } from "@/test/withQueryClient";

/** Catalog hooks need a QueryClient; no AppProvider → reads stay disabled. */
const render = (ui: ReactElement) =>
  rtlRender(ui, { wrapper: createQueryClientWrapper() });

async function openBankCreate(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByTestId("funding-section-add-bank"));
  await user.click(screen.getByRole("menuitem", { name: "銀行" }));
}

async function openChildCreate(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByTestId("funding-section-add-bank"));
  await user.click(screen.getByRole("menuitem", { name: "帳號／信用卡" }));
}

async function goOtherSegment(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByTestId("funding-segment-other"));
}

describe("FundingManager", () => {
  beforeEach(() => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      banks: [],
      fundingLocations: [],
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("uses accounts layout with segment and bank list by default", () => {
    render(<FundingManager />);
    expect(screen.getByTestId("funding-accounts-layout")).toBeInTheDocument();
    expect(screen.getByTestId("funding-accounts-segment")).toBeInTheDocument();
    expect(screen.getByTestId("funding-segment-banks")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("funding-accounts-forms")).toBeInTheDocument();
    expect(screen.getByTestId("funding-accounts-list")).toBeInTheDocument();
    expect(screen.queryByTestId("funding-other-list")).toBeNull();
    expect(screen.queryByText("銀行列表")).toBeNull();
    expect(screen.queryByText("其他列表")).toBeNull();
  });

  it("collapses forms by default; shows segment add and short intro", () => {
    render(<FundingManager />);
    expect(screen.queryByTestId("funding-form-bank")).toBeNull();
    expect(screen.queryByTestId("funding-form-child")).toBeNull();
    expect(screen.queryByTestId("funding-form-other")).toBeNull();
    expect(screen.getByTestId("funding-section-add-bank")).toBeInTheDocument();
    expect(screen.queryByTestId("funding-section-add-other")).toBeNull();
    const intro = screen.getByTestId("funding-accounts-intro");
    expect(intro).toBeInTheDocument();
    expect(intro).not.toHaveAttribute("open");
    expect(
      within(intro).getByText("先建立銀行，再新增帳號／信用卡。"),
    ).toBeInTheDocument();
  });

  it("switches to other segment and remounts back to banks", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<FundingManager />);
    await goOtherSegment(user);
    expect(screen.getByTestId("funding-segment-other")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("funding-other-list")).toBeInTheDocument();
    expect(screen.queryByTestId("funding-accounts-list")).toBeNull();
    expect(screen.getByTestId("funding-section-add-other")).toBeInTheDocument();
    unmount();
    render(<FundingManager />);
    expect(screen.getByTestId("funding-segment-banks")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("funding-accounts-list")).toBeInTheDocument();
  });

  it("keeps Edit on rows; Disable/Delete live in overflow menu", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      banks: [
        {
          id: "b1",
          name: "國泰世華",
          typical_statement_day: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      fundingLocations: [
        {
          id: "acc1",
          name: "活存",
          kind: "bank_account",
          bank_id: "b1",
          currency: "TWD",
          balance: 100,
          card_last4: null,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    render(<FundingManager />);

    const list = screen.getByTestId("funding-accounts-list");
    expect(within(list).queryByRole("button", { name: "停用" })).toBeNull();
    expect(within(list).queryByRole("button", { name: "刪除" })).toBeNull();
    expect(
      within(list).getAllByRole("button", { name: "編輯" }).length,
    ).toBeGreaterThan(0);

    const accountRow = within(list)
      .getByText(/帳 · 活存/)
      .closest("li") as HTMLElement;
    const overflow = within(accountRow).getByTestId("row-overflow-menu");
    expect(overflow.className).toMatch(/ftBtn--visual_menu/);
    expect(overflow.className).toMatch(/ftBtn--icon_true/);
    expect(overflow).toHaveAttribute("aria-expanded", "false");
    await user.click(overflow);
    expect(overflow).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("menuitem", { name: "停用" })).toBeInTheDocument();
    await user.click(screen.getByRole("menuitem", { name: "停用" }));
    expect(
      useFinanceStore.getState().fundingLocations.find((l) => l.id === "acc1")
        ?.is_deleted,
    ).toBe(1);
  });

  it("blocks card/account create until a bank exists; then allows accounts and cards", async () => {
    const user = userEvent.setup();
    render(<FundingManager />);

    await user.click(screen.getByTestId("funding-section-add-bank"));
    expect(
      screen.getByRole("menuitem", { name: "帳號／信用卡" }),
    ).toBeDisabled();
    await user.click(screen.getByRole("menuitem", { name: "銀行" }));

    const bankForm = screen.getByTestId("funding-form-bank");
    await user.type(
      within(bankForm).getByPlaceholderText("銀行名稱"),
      "國泰世華",
    );
    await user.click(
      within(bankForm).getByRole("button", { name: "建立銀行" }),
    );
    expect(screen.getAllByText("國泰世華").length).toBeGreaterThan(0);
    expect(screen.queryByTestId("funding-form-bank")).toBeNull();

    const bank = useFinanceStore
      .getState()
      .banks.find((b) => b.name === "國泰世華");
    expect(bank).toBeTruthy();

    await openChildCreate(user);
    const childForm = screen.getByTestId("funding-form-child");
    expect(screen.queryByTestId("funding-form-bank")).toBeNull();

    await user.click(
      within(childForm).getByRole("combobox", { name: "選擇銀行" }),
    );
    await user.click(screen.getByRole("option", { name: "國泰世華" }));
    const nameInput = within(childForm).getByPlaceholderText("名稱");
    fireEvent.change(nameInput, { target: { value: "活存" } });
    await user.click(within(childForm).getByRole("button", { name: "新增" }));
    expect(screen.getByText(/帳 · 活存/)).toBeInTheDocument();
    expect(screen.queryByTestId("funding-form-child")).toBeNull();

    await openChildCreate(user);
    const childForm2 = screen.getByTestId("funding-form-child");
    await user.click(
      within(childForm2).getByRole("combobox", { name: "選擇銀行" }),
    );
    await user.click(screen.getByRole("option", { name: "國泰世華" }));
    await user.click(
      within(childForm2).getByRole("combobox", { name: "帳號類型" }),
    );
    await user.click(screen.getByRole("option", { name: "信用卡" }));
    fireEvent.change(within(childForm2).getByPlaceholderText("名稱"), {
      target: { value: "CUBE" },
    });
    await user.click(within(childForm2).getByRole("button", { name: "新增" }));
    expect(screen.getByText(/卡 · CUBE/)).toBeInTheDocument();

    await openChildCreate(user);
    const childForm3 = screen.getByTestId("funding-form-child");
    await user.click(
      within(childForm3).getByRole("combobox", { name: "選擇銀行" }),
    );
    await user.click(screen.getByRole("option", { name: "國泰世華" }));
    const name3 = within(childForm3).getByPlaceholderText("名稱");
    fireEvent.change(name3, { target: { value: "外幣" } });
    await user.click(within(childForm3).getByRole("button", { name: "新增" }));
    expect(screen.getByText(/帳 · 外幣/)).toBeInTheDocument();
  }, 60_000);

  it("creates payable other under 其他 without cash type option", async () => {
    const user = userEvent.setup();
    render(<FundingManager />);

    expect(screen.queryByText("遷移舊水箱")).not.toBeInTheDocument();

    await goOtherSegment(user);
    await user.click(screen.getByTestId("funding-section-add-other"));
    const otherForm = screen.getByTestId("funding-form-other");
    expect(within(otherForm).queryByText("身上現金")).not.toBeInTheDocument();
    expect(
      within(otherForm).queryByRole("option", { name: "身上現金" }),
    ).not.toBeInTheDocument();
    await user.type(within(otherForm).getByPlaceholderText("名稱"), "悠遊卡");
    await user.click(within(otherForm).getByRole("button", { name: "新增" }));
    expect(screen.getByText("悠遊卡")).toBeInTheDocument();
    expect(screen.getByText(/其他 · TWD/)).toBeInTheDocument();
    expect(screen.getByText(/可支付/)).toBeInTheDocument();
    expect(screen.queryByTestId("funding-form-other")).toBeNull();

    const created = useFinanceStore
      .getState()
      .fundingLocations.find((l) => l.name === "悠遊卡");
    expect(created?.kind).toBe("other");

    const otherList = screen.getByTestId("funding-other-list");
    const row = within(otherList)
      .getByText("悠遊卡")
      .closest("li") as HTMLElement;
    expect(within(row).queryByRole("button", { name: "停用" })).toBeNull();
    await user.click(within(row).getByTestId("row-overflow-menu"));
    expect(screen.getByRole("menuitem", { name: "停用" })).toBeInTheDocument();
  });

  it("edits existing cash without kind selector", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      banks: [],
      fundingLocations: [
        {
          id: "cash1",
          name: "身上現金",
          kind: "cash",
          bank_id: null,
          currency: "TWD",
          balance: 0,
          card_last4: null,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    render(<FundingManager />);
    await goOtherSegment(user);
    const otherList = screen.getByTestId("funding-other-list");
    await user.click(within(otherList).getByRole("button", { name: "編輯" }));
    const otherForm = screen.getByTestId("funding-form-other");
    expect(within(otherForm).getByText("編輯身上現金")).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "身上現金" })).toBeNull();
    const nameInput = within(otherForm).getByPlaceholderText(
      "名稱（預設：身上現金）",
    );
    await user.clear(nameInput);
    await user.type(nameInput, "口袋現金");
    await user.click(within(otherForm).getByRole("button", { name: "儲存" }));
    const cash = useFinanceStore
      .getState()
      .fundingLocations.find((l) => l.id === "cash1");
    expect(cash?.kind).toBe("cash");
    expect(cash?.name).toBe("口袋現金");
    expect(screen.queryByTestId("funding-form-other")).toBeNull();
  });

  it("edits bank account name with same id; blank and cancel do not change", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      banks: [
        {
          id: "b1",
          name: "國泰世華",
          typical_statement_day: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      fundingLocations: [
        {
          id: "acc1",
          name: "活存",
          kind: "bank_account",
          bank_id: "b1",
          currency: "TWD",
          balance: 100,
          card_last4: null,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    render(<FundingManager />);

    const forms = screen.getByTestId("funding-accounts-forms");
    const list = screen.getByTestId("funding-accounts-list");
    const accountRow = within(list)
      .getByText(/帳 · 活存/)
      .closest("li") as HTMLElement;
    await user.click(within(accountRow).getByRole("button", { name: "編輯" }));
    const childForm = screen.getByTestId("funding-form-child");
    expect(within(childForm).getByText("編輯帳號")).toBeInTheDocument();
    expect(screen.queryByTestId("funding-form-bank")).toBeNull();
    expect(screen.queryByTestId("funding-form-other")).toBeNull();

    const nameInput = within(childForm).getByPlaceholderText("名稱");
    await user.clear(nameInput);
    await user.click(within(childForm).getByRole("button", { name: "儲存" }));
    expect(within(forms).getByText("請填寫名稱")).toBeInTheDocument();
    expect(
      useFinanceStore.getState().fundingLocations.find((l) => l.id === "acc1")
        ?.name,
    ).toBe("活存");

    await user.type(nameInput, "薪轉戶");
    await user.click(within(childForm).getByRole("button", { name: "取消" }));
    expect(
      useFinanceStore.getState().fundingLocations.find((l) => l.id === "acc1")
        ?.name,
    ).toBe("活存");
    expect(screen.queryByTestId("funding-form-child")).toBeNull();

    await user.click(within(accountRow).getByRole("button", { name: "編輯" }));
    const childForm2 = screen.getByTestId("funding-form-child");
    const nameInput2 = within(childForm2).getByPlaceholderText("名稱");
    await user.clear(nameInput2);
    await user.type(nameInput2, "薪轉戶");
    await user.click(within(childForm2).getByRole("button", { name: "儲存" }));
    const saved = useFinanceStore
      .getState()
      .fundingLocations.find((l) => l.id === "acc1");
    expect(saved?.name).toBe("薪轉戶");
    expect(saved?.bank_id).toBe("b1");
    expect(saved?.kind).toBe("bank_account");
    expect(saved?.currency).toBe("TWD");
    expect(saved?.balance).toBe(100);
    expect(screen.getByText(/帳 · 薪轉戶/)).toBeInTheDocument();
  });

  it("edits credit card name and last4; rejects invalid last4", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      banks: [
        {
          id: "b1",
          name: "國泰世華",
          typical_statement_day: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      fundingLocations: [
        {
          id: "card1",
          name: "CUBE",
          kind: "credit_card",
          bank_id: "b1",
          currency: "TWD",
          balance: 0,
          card_last4: "6126",
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    render(<FundingManager />);

    const forms = screen.getByTestId("funding-accounts-forms");
    const list = screen.getByTestId("funding-accounts-list");
    const cardRow = within(list)
      .getByText(/卡 · CUBE/)
      .closest("li") as HTMLElement;
    await user.click(within(cardRow).getByRole("button", { name: "編輯" }));
    const childForm = screen.getByTestId("funding-form-child");
    expect(within(childForm).getByText("編輯信用卡")).toBeInTheDocument();

    const nameInput = within(childForm).getByPlaceholderText("名稱");
    const last4Input =
      within(childForm).getByPlaceholderText("卡號末四碼（選填）");

    await user.clear(nameInput);
    await user.click(within(childForm).getByRole("button", { name: "儲存" }));
    expect(within(forms).getByText("請填寫名稱")).toBeInTheDocument();
    expect(
      useFinanceStore.getState().fundingLocations.find((l) => l.id === "card1")
        ?.name,
    ).toBe("CUBE");

    await user.type(nameInput, "CUBE 主卡");
    await user.clear(last4Input);
    await user.type(last4Input, "12");
    await user.click(within(childForm).getByRole("button", { name: "儲存" }));
    expect(
      within(forms).getByText("卡號末四碼須為 4 位數字"),
    ).toBeInTheDocument();
    const unchanged = useFinanceStore
      .getState()
      .fundingLocations.find((l) => l.id === "card1");
    expect(unchanged?.name).toBe("CUBE");
    expect(unchanged?.card_last4).toBe("6126");

    await user.clear(last4Input);
    await user.type(last4Input, "7553");
    await user.click(within(childForm).getByRole("button", { name: "儲存" }));
    let saved = useFinanceStore
      .getState()
      .fundingLocations.find((l) => l.id === "card1");
    expect(saved?.name).toBe("CUBE 主卡");
    expect(saved?.card_last4).toBe("7553");
    expect(saved?.id).toBe("card1");
    expect(screen.getByText(/卡 · CUBE 主卡/)).toBeInTheDocument();
    expect(screen.getByText(/\*\*\*\*7553/)).toBeInTheDocument();

    const cardRow2 = within(list)
      .getByText(/卡 · CUBE 主卡/)
      .closest("li") as HTMLElement;
    await user.click(within(cardRow2).getByRole("button", { name: "編輯" }));
    const childForm2 = screen.getByTestId("funding-form-child");
    await user.clear(
      within(childForm2).getByPlaceholderText("卡號末四碼（選填）"),
    );
    await user.click(within(childForm2).getByRole("button", { name: "儲存" }));
    saved = useFinanceStore
      .getState()
      .fundingLocations.find((l) => l.id === "card1");
    expect(saved?.card_last4).toBeNull();
    expect(screen.queryByText(/\*\*\*\*/)).toBeNull();
  });

  it("confirms before discarding dirty form when switching segment", async () => {
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(false);
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      banks: [
        {
          id: "b1",
          name: "國泰世華",
          typical_statement_day: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      fundingLocations: [],
    });
    render(<FundingManager />);
    await openBankCreate(user);
    const bankForm = screen.getByTestId("funding-form-bank");
    await user.type(within(bankForm).getByPlaceholderText("銀行名稱"), "草稿");
    await user.click(screen.getByTestId("funding-segment-other"));
    expect(window.confirm).toHaveBeenCalled();
    expect(screen.getByTestId("funding-form-bank")).toBeInTheDocument();
    expect(screen.queryByTestId("funding-form-other")).toBeNull();
    expect(within(bankForm).getByPlaceholderText("銀行名稱")).toHaveValue(
      "草稿",
    );
    expect(screen.getByTestId("funding-segment-banks")).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("keeps section add usable after collapse (narrow smoke)", async () => {
    const user = userEvent.setup();
    render(<FundingManager />);
    await goOtherSegment(user);
    expect(screen.getByTestId("funding-section-add-other")).toBeEnabled();
    await user.click(screen.getByTestId("funding-section-add-other"));
    expect(screen.getByTestId("funding-form-other")).toBeInTheDocument();
    await user.click(
      within(screen.getByTestId("funding-form-other")).getByRole("button", {
        name: "取消",
      }),
    );
    expect(screen.queryByTestId("funding-form-other")).toBeNull();
    await user.click(screen.getByTestId("funding-segment-banks"));
    await user.click(screen.getByTestId("funding-section-add-bank"));
    expect(screen.getByRole("menuitem", { name: "銀行" })).toBeInTheDocument();
  });

  it("renders empty state in other segment when no custom funding locations", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      banks: [],
      fundingLocations: [],
    });
    render(<FundingManager embedded />);
    expect(screen.getByTestId("funding-accounts-layout")).toHaveClass(
      "funding-accounts-layout--fill",
    );
    await goOtherSegment(user);
    expect(
      screen.getByText("尚無其他項目。請點「新增」建立。"),
    ).toBeInTheDocument();
  });

  describe("wide desktop split columns", () => {
    const originalMatchMedia = window.matchMedia;
    let listeners: Array<(e: MediaQueryListEvent) => void> = [];
    let matchesWide = true;

    beforeEach(() => {
      listeners = [];
      matchesWide = true;
      window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        get matches() {
          return query.includes("1024px") ? matchesWide : false;
        },
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: (
          _type: string,
          cb: (e: MediaQueryListEvent) => void,
        ) => {
          listeners.push(cb);
        },
        removeEventListener: (
          _type: string,
          cb: (e: MediaQueryListEvent) => void,
        ) => {
          listeners = listeners.filter((l) => l !== cb);
        },
        dispatchEvent: vi.fn(),
      }));
    });

    afterEach(() => {
      window.matchMedia = originalMatchMedia;
    });

    it("shows both banks and other columns simultaneously with independent add controls", () => {
      useFinanceStore.getState().importState({
        ...DEFAULT_STATE,
        banks: [
          {
            id: "b1",
            name: "國泰世華",
            typical_statement_day: 15,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        fundingLocations: [
          {
            id: "cash1",
            name: "身上現金",
            kind: "cash",
            bank_id: null,
            currency: "TWD",
            balance: 0,
            card_last4: null,
            can_pay: 1,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      });

      render(<FundingManager embedded allowSplitColumns />);

      expect(
        screen.getByTestId("funding-accounts-columns"),
      ).toBeInTheDocument();
      expect(screen.queryByTestId("funding-accounts-segment")).toBeNull();
      expect(screen.getByTestId("funding-accounts-list")).toBeInTheDocument();
      expect(screen.getByTestId("funding-other-list")).toBeInTheDocument();
      expect(
        screen.getByTestId("funding-section-add-bank"),
      ).toBeInTheDocument();
      expect(
        screen.getByTestId("funding-section-add-other"),
      ).toBeInTheDocument();
      expect(screen.getByText("國泰世華")).toBeInTheDocument();
      expect(screen.getByText("身上現金")).toBeInTheDocument();
    });

    it("prompts unsaved-changes confirmation when switching forms across columns", async () => {
      const user = userEvent.setup();
      vi.spyOn(window, "confirm").mockReturnValue(false);
      useFinanceStore.getState().importState({
        ...DEFAULT_STATE,
        banks: [
          {
            id: "b1",
            name: "國泰世華",
            typical_statement_day: null,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        fundingLocations: [],
      });

      render(<FundingManager embedded allowSplitColumns />);

      await openBankCreate(user);
      const bankForm = screen.getByTestId("funding-form-bank");
      await user.type(
        within(bankForm).getByPlaceholderText("銀行名稱"),
        "草稿",
      );

      await user.click(screen.getByTestId("funding-section-add-other"));
      expect(window.confirm).toHaveBeenCalled();
      expect(screen.getByTestId("funding-form-bank")).toBeInTheDocument();
      expect(screen.queryByTestId("funding-form-other")).toBeNull();
      expect(within(bankForm).getByPlaceholderText("銀行名稱")).toHaveValue(
        "草稿",
      );
    });

    it("syncs segment, closes form, and clears dirty checkers when viewport narrows across 1024px", async () => {
      const user = userEvent.setup();
      const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);

      render(<FundingManager embedded allowSplitColumns />);

      await user.click(screen.getByTestId("funding-section-add-other"));
      const otherForm = screen.getByTestId("funding-form-other");
      await user.type(within(otherForm).getByPlaceholderText("名稱"), "草稿");

      act(() => {
        matchesWide = false;
        for (const listener of listeners) {
          listener({ matches: false } as MediaQueryListEvent);
        }
      });

      expect(
        screen.getByTestId("funding-accounts-segment"),
      ).toBeInTheDocument();
      expect(screen.getByTestId("funding-segment-other")).toHaveAttribute(
        "aria-selected",
        "true",
      );
      expect(screen.queryByTestId("funding-form-other")).toBeNull();

      confirmSpy.mockClear();
      await user.click(screen.getByTestId("funding-segment-banks"));
      expect(confirmSpy).not.toHaveBeenCalled();
      expect(screen.getByTestId("funding-segment-banks")).toHaveAttribute(
        "aria-selected",
        "true",
      );
    });
  });
});

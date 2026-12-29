import {
  cleanup,
  render as rtlRender,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CategoryGroupsPanel } from "@/features/manage-tank-types/ui/CategoryGroupsPanel";
import { AppProvider } from "@/shared/model/appContext";
import { useFinanceStore } from "@/shared/model/finance/financeStore";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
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

function seedCategories() {
  useFinanceStore.getState().importState({
    ...DEFAULT_STATE,
    groups: [
      { id: "g_food", name: "餐飲", updated_at: 1, is_deleted: 0 },
      { id: "g_drink", name: "飲料", updated_at: 1, is_deleted: 0 },
      { id: "g_sys", name: "系統", updated_at: 1, is_deleted: 0 },
    ],
    categories: [
      {
        id: "cat_coffee",
        group_id: "g_food",
        name: "咖啡",
        type: "expense",
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "cat_lunch",
        group_id: "g_food",
        name: "午餐",
        type: "expense",
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "cat_bonus",
        group_id: "g_food",
        name: "獎金",
        type: "income",
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "cat_init",
        group_id: "g_sys",
        name: "初始化",
        type: "income",
        updated_at: 1,
        is_deleted: 0,
      },
    ],
    transactions: [
      {
        id: "tx1",
        date: "2026-08-01",
        category_id: "cat_coffee",
        amount: -80,
        source_funding_id: "t1",
        dest_funding_id: null,
        description: null,
        currency: "TWD",
        exchange_rate: 1,
        updated_at: 1,
        is_deleted: 0,
        kind: "cash",
      },
    ],
  });
}

describe("CategoryGroupsPanel", () => {
  beforeEach(() => {
    seedCategories();
  });

  afterEach(() => {
    cleanup();
  });

  it("uses categories layout with forms and list regions", () => {
    render(<CategoryGroupsPanel embedded />);
    expect(
      screen.getByTestId("categories-settings-layout"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("categories-settings-forms")).toBeInTheDocument();
    expect(screen.getByTestId("categories-settings-list")).toBeInTheDocument();
    expect(screen.getByText("咖啡")).toBeInTheDocument();
    expect(screen.getByText("午餐")).toBeInTheDocument();
  });

  it("keeps Edit on rows; Delete and Migrate live in overflow menu", async () => {
    const user = userEvent.setup();
    render(<CategoryGroupsPanel embedded />);
    const list = screen.getByTestId("categories-settings-list");
    const coffeeRow = within(list)
      .getByText("咖啡")
      .closest(".settings-cat-row");
    expect(coffeeRow).toBeTruthy();
    expect(
      within(coffeeRow as HTMLElement).getByText("編輯"),
    ).toBeInTheDocument();
    expect(within(list).queryByText("刪除")).not.toBeInTheDocument();
    expect(within(list).queryByText("遷移分類")).not.toBeInTheDocument();

    const overflow = within(coffeeRow as HTMLElement).getByTestId(
      "row-overflow-menu",
    );
    expect(overflow.className).toMatch(/ftBtn--visual_menu/);
    expect(overflow.className).toMatch(/ftBtn--icon_true/);
    expect(overflow).toHaveAttribute("aria-expanded", "false");
    await user.click(overflow);
    expect(overflow).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("menuitem", { name: "遷移分類" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "刪除" })).toBeInTheDocument();
  });

  it("uses the same overflow trigger style on the group switcher row", async () => {
    const user = userEvent.setup();
    render(<CategoryGroupsPanel embedded />);
    const forms = screen.getByTestId("categories-settings-forms");
    const groupOverflow = within(forms).getByTestId("row-overflow-menu");
    expect(groupOverflow.className).toMatch(/ftBtn--visual_menu/);
    expect(groupOverflow).toHaveAttribute("aria-expanded", "false");
    await user.click(groupOverflow);
    expect(groupOverflow).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("menuitem", { name: "刪除" })).toBeInTheDocument();
  });
  it("migrates a subject to another group and keeps category id for txs", async () => {
    const user = userEvent.setup();
    render(<CategoryGroupsPanel embedded />);
    const list = screen.getByTestId("categories-settings-list");
    const coffeeRow = within(list)
      .getByText("咖啡")
      .closest(".settings-cat-row");
    await user.click(
      within(coffeeRow as HTMLElement).getByTestId("row-overflow-menu"),
    );
    await user.click(screen.getByRole("menuitem", { name: "遷移分類" }));

    expect(screen.getByTestId("category-migrate-dialog")).toBeInTheDocument();
    await user.click(screen.getByTestId("category-migrate-confirm"));

    expect(
      screen.queryByTestId("category-migrate-dialog"),
    ).not.toBeInTheDocument();
    const moved = useFinanceStore
      .getState()
      .categories.find((c) => c.id === "cat_coffee");
    expect(moved?.group_id).toBe("g_drink");
    expect(
      useFinanceStore.getState().transactions.find((t) => t.id === "tx1")
        ?.category_id,
    ).toBe("cat_coffee");
  });

  it("prefills type select when editing income then resets to expense on cancel", async () => {
    const user = userEvent.setup();
    render(<CategoryGroupsPanel embedded />);
    const forms = screen.getByTestId("categories-settings-forms");
    const list = screen.getByTestId("categories-settings-list");
    const typeSelect = within(forms).getByRole("combobox", {
      name: "科目類型",
    });
    expect(typeSelect).toHaveTextContent("支出");

    const bonusRow = within(list)
      .getByText("獎金")
      .closest(".settings-cat-row") as HTMLElement;
    await user.click(within(bonusRow).getByText("編輯"));
    expect(typeSelect).toHaveTextContent("收入");
    expect(within(forms).getByLabelText("編輯科目名稱")).toHaveValue("獎金");

    await user.click(within(forms).getByText("取消"));
    expect(typeSelect).toHaveTextContent("支出");

    const coffeeRow = within(list)
      .getByText("咖啡")
      .closest(".settings-cat-row") as HTMLElement;
    await user.click(within(coffeeRow).getByText("編輯"));
    expect(typeSelect).toHaveTextContent("支出");
  });

  it("saves type change; blank name keeps name; cancel does not write", async () => {
    const user = userEvent.setup();
    render(<CategoryGroupsPanel embedded />);
    const forms = screen.getByTestId("categories-settings-forms");
    const list = screen.getByTestId("categories-settings-list");

    const bonusRow = within(list)
      .getByText("獎金")
      .closest(".settings-cat-row") as HTMLElement;
    await user.click(within(bonusRow).getByText("編輯"));

    const typeSelect = within(forms).getByRole("combobox", {
      name: "科目類型",
    });
    await user.click(typeSelect);
    await user.click(screen.getByRole("option", { name: "支出" }));
    await user.click(within(forms).getByText("儲存科目"));

    expect(
      useFinanceStore.getState().categories.find((c) => c.id === "cat_bonus")
        ?.type,
    ).toBe("expense");
    expect(typeSelect).toHaveTextContent("支出");
    const bonusRowAfter = within(list)
      .getByText("獎金")
      .closest(".settings-cat-row") as HTMLElement;
    expect(within(bonusRowAfter).getByTitle("支出")).toBeInTheDocument();

    await user.click(within(bonusRowAfter).getByText("編輯"));
    await user.clear(within(forms).getByLabelText("編輯科目名稱"));
    await user.click(typeSelect);
    await user.click(screen.getByRole("option", { name: "收入" }));
    await user.click(within(forms).getByText("儲存科目"));

    const afterBlank = useFinanceStore
      .getState()
      .categories.find((c) => c.id === "cat_bonus");
    expect(afterBlank?.name).toBe("獎金");
    expect(afterBlank?.type).toBe("income");

    const bonusRowAgain = within(list)
      .getByText("獎金")
      .closest(".settings-cat-row") as HTMLElement;
    await user.click(within(bonusRowAgain).getByText("編輯"));
    await user.click(typeSelect);
    await user.click(screen.getByRole("option", { name: "支出" }));
    await user.click(within(forms).getByText("取消"));
    expect(
      useFinanceStore.getState().categories.find((c) => c.id === "cat_bonus")
        ?.type,
    ).toBe("income");
  });

  it("still creates a subject with the selected type after leaving edit", async () => {
    const user = userEvent.setup();
    render(<CategoryGroupsPanel embedded />);
    const forms = screen.getByTestId("categories-settings-forms");
    const list = screen.getByTestId("categories-settings-list");

    const bonusRow = within(list)
      .getByText("獎金")
      .closest(".settings-cat-row") as HTMLElement;
    await user.click(within(bonusRow).getByText("編輯"));
    await user.click(within(forms).getByText("取消"));

    const typeSelect = within(forms).getByRole("combobox", {
      name: "科目類型",
    });
    await user.click(typeSelect);
    await user.click(screen.getByRole("option", { name: "收入" }));
    await waitFor(() => {
      expect(typeSelect).toHaveTextContent("收入");
      expect(typeSelect).toHaveAttribute("aria-expanded", "false");
      expect(typeSelect).toHaveFocus();
    });
    const nameInput = within(forms).getByLabelText("科目名稱");
    await user.type(nameInput, "分紅");
    expect(nameInput).toHaveValue("分紅");
    await user.click(within(forms).getByText("新增科目"));

    await waitFor(
      () => {
        const created = useFinanceStore
          .getState()
          .categories.find((c) => c.name === "分紅" && c.is_deleted !== 1);
        expect(created?.type).toBe("income");
        expect(created?.group_id).toBe("g_food");
      },
      { timeout: 3000 },
    );
  });
});

describe("CategoryGroupsPanel catalog read path (100)", () => {
  beforeEach(() => {
    seedCategories();
    get.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("issues no catalog request while logged out", () => {
    render(<CategoryGroupsPanel embedded />);
    expect(get).not.toHaveBeenCalled();
    expect(screen.getByText("咖啡")).toBeInTheDocument();
  });

  it("overlays server rows: newer group name wins, server-only subject appears", async () => {
    get.mockImplementation(() => ({
      json: () =>
        Promise.resolve({
          groups: [
            {
              id: "g_food",
              name: "餐飲（伺服器）",
              updated_at: 99,
              is_deleted: 0,
            },
          ],
          categories: [
            {
              id: "cat_server",
              group_id: "g_food",
              name: "伺服器科目",
              type: "expense",
              updated_at: 99,
              is_deleted: 0,
            },
          ],
        }),
    }));

    renderSignedIn(<CategoryGroupsPanel embedded />);

    await waitFor(() =>
      expect(screen.getByText("伺服器科目")).toBeInTheDocument(),
    );
    expect(String(get.mock.calls[0]?.[0])).toBe("categories");
    // Local-only subjects survive the overlay.
    expect(screen.getByText("咖啡")).toBeInTheDocument();
    expect(
      within(screen.getByTestId("categories-settings-list")).getByText(
        /餐飲（伺服器）/,
      ),
    ).toBeInTheDocument();
  });

  it("keeps store categories rendered when the read fails", async () => {
    get.mockImplementation(() => ({
      json: () => Promise.reject(new Error("boom")),
    }));

    renderSignedIn(<CategoryGroupsPanel embedded />);

    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(screen.getByText("咖啡")).toBeInTheDocument();
    expect(screen.getByText("午餐")).toBeInTheDocument();
  });
});

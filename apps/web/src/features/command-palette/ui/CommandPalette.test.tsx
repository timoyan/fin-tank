import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  CategoryItem,
  FundingLocation,
  Transaction,
} from "@/shared/model/finance/types";
import { CommandPalette, type CommandPaletteProps } from "./CommandPalette";

const CATEGORIES: CategoryItem[] = [
  {
    id: "cat-food",
    group_id: "g1",
    name: "餐飲",
    type: "expense",
    updated_at: 1,
    is_deleted: 0,
  },
];

const TANKS: FundingLocation[] = [
  {
    id: "tank-1",
    name: "現金錢包",
    kind: "cash",
    bank_id: null,
    currency: "TWD",
    balance: 1000,
    can_pay: 1,
    updated_at: 1,
    is_deleted: 0,
  },
];

const TRANSACTIONS: Transaction[] = [
  {
    id: "tx/special?id=1",
    date: "2026-12-20",
    category_id: "cat-food",
    amount: -180,
    source_funding_id: "tank-1",
    dest_funding_id: null,
    description: "牛肉麵午餐",
    currency: "TWD",
    exchange_rate: 1,
    updated_at: 200,
    is_deleted: 0,
  },
  {
    id: "tx-deleted",
    date: "2026-12-21",
    category_id: "cat-food",
    amount: -90,
    source_funding_id: "tank-1",
    dest_funding_id: null,
    description: "牛肉麵已刪除",
    currency: "TWD",
    exchange_rate: 1,
    updated_at: 300,
    is_deleted: 1,
  },
];

function setup(overrides: Partial<CommandPaletteProps> = {}) {
  const props: CommandPaletteProps = {
    open: true,
    onClose: vi.fn(),
    onNavigate: vi.fn(),
    onOpenRecord: vi.fn(),
    onOpenChat: vi.fn(),
    onOpenRates: vi.fn(),
    onSyncAll: vi.fn(),
    transactions: TRANSACTIONS,
    categories: CATEGORIES,
    fundingLocations: TANKS,
    ...overrides,
  };
  render(<CommandPalette {...props} />);
  return props;
}

describe("CommandPalette", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows navigation and action groups on empty query without dumping transactions", () => {
    setup();
    expect(
      screen.getByRole("combobox", { name: "搜尋頁面、動作或個人流水" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    expect(screen.getByText("導覽")).toBeInTheDocument();
    expect(screen.getByText("動作")).toBeInTheDocument();
    expect(screen.queryByText("流水紀錄")).not.toBeInTheDocument();
    expect(screen.queryByText("牛肉麵午餐")).not.toBeInTheDocument();
  });

  it("executes action commands via Enter after filtering", async () => {
    const user = userEvent.setup();
    const props = setup();
    const input = screen.getByRole("combobox");

    await user.type(input, "匯率");
    await user.keyboard("{Enter}");

    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(props.onOpenRates).toHaveBeenCalledTimes(1);
  });

  it("searches non-deleted transactions and navigates with URL-encoded id", async () => {
    const user = userEvent.setup();
    const props = setup();
    const input = screen.getByRole("combobox");

    await user.type(input, "牛肉麵");

    expect(screen.getByText("流水紀錄")).toBeInTheDocument();
    expect(screen.getByText("牛肉麵午餐")).toBeInTheDocument();
    expect(screen.queryByText("牛肉麵已刪除")).not.toBeInTheDocument();

    await user.click(screen.getByRole("option", { name: /牛肉麵午餐/ }));

    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(props.onNavigate).toHaveBeenCalledWith(
      `/personal?tx=${encodeURIComponent("tx/special?id=1")}`,
    );
  });

  it("wraps ArrowUp/ArrowDown selection and executes active option on Enter", async () => {
    const user = userEvent.setup();
    const props = setup();
    const input = screen.getByRole("combobox");
    expect(input).toHaveFocus();
    const options = screen.getAllByRole("option");

    expect(options[0]).toHaveAttribute("aria-selected", "true");

    // Wrap from first to last ("立即同步")
    await user.keyboard("{ArrowUp}");
    expect(options[options.length - 1]).toHaveAttribute(
      "aria-selected",
      "true",
    );

    // Wrap from last back to first ("總覽")
    await user.keyboard("{ArrowDown}");
    expect(options[0]).toHaveAttribute("aria-selected", "true");

    expect(input).toHaveAttribute("aria-activedescendant", options[0]?.id);

    await user.keyboard("{Enter}");
    expect(props.onNavigate).toHaveBeenCalledWith("/dashboard");
  });

  it("ignores Enter and ArrowDown during IME composition", () => {
    const props = setup();
    const input = screen.getByRole("combobox");
    const options = screen.getAllByRole("option");

    expect(options[0]).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(input, { key: "ArrowDown", isComposing: true });
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(options[1]).toHaveAttribute("aria-selected", "false");

    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(props.onClose).not.toHaveBeenCalled();
    expect(props.onNavigate).not.toHaveBeenCalled();
  });

  it("shows empty state and ignores Enter when nothing matches", async () => {
    const user = userEvent.setup();
    const props = setup();
    const input = screen.getByRole("combobox");

    await user.type(input, "zzzz-no-match-9999");

    expect(screen.getByText("找不到符合的項目")).toBeInTheDocument();
    await user.keyboard("{Enter}");
    expect(props.onClose).not.toHaveBeenCalled();
    expect(props.onNavigate).not.toHaveBeenCalled();
  });

  it("closes on Escape", async () => {
    const user = userEvent.setup();
    const props = setup();

    await user.keyboard("{Escape}");
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
});

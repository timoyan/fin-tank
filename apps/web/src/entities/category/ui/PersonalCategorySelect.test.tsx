import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PersonalCategorySelect from "@/entities/category/ui/PersonalCategorySelect";
import { setPersonalReadsReady } from "@/shared/lib/personalReadsGate";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";
import { createQueryClientWrapper } from "@/test/withQueryClient";

/** Catalog merge hooks need a QueryClient; keep reads closed so store overlay is used. */
const renderWithClient = (ui: ReactElement) =>
  render(ui, { wrapper: createQueryClientWrapper() });

function seedCategories() {
  useFinanceStore.getState().importState({
    ...DEFAULT_STATE,
    groups: [
      { id: "g1", name: "餐飲", updated_at: 1, is_deleted: 0 },
      { id: "g2", name: "薪資", updated_at: 1, is_deleted: 0 },
    ],
    categories: [
      {
        id: "c-lunch",
        group_id: "g1",
        name: "午餐",
        type: "expense",
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "c-salary",
        group_id: "g2",
        name: "月薪",
        type: "income",
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "c-gone",
        group_id: "g1",
        name: "已刪",
        type: "expense",
        updated_at: 1,
        is_deleted: 1,
      },
    ],
  });
}

describe("PersonalCategorySelect", () => {
  beforeEach(() => {
    setPersonalReadsReady(false);
    seedCategories();
  });

  afterEach(() => {
    cleanup();
  });

  it("filter mode includes 全部科目 and grouped labels", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithClient(
      <PersonalCategorySelect
        mode="filter"
        value=""
        onChange={onChange}
        aria-label="篩選科目"
      />,
    );

    await user.click(screen.getByRole("combobox", { name: "篩選科目" }));
    expect(
      await screen.findByRole("option", { name: "全部科目" }),
    ).toBeInTheDocument();
    expect(screen.getByText("餐飲")).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "午餐 (支出)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "月薪 (收入)" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "已刪 (支出)" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("option", { name: "午餐 (支出)" }));
    expect(onChange).toHaveBeenCalledWith("c-lunch");
  });

  it("allowedCategoryIds limits options to the given ids", async () => {
    const user = userEvent.setup();
    renderWithClient(
      <PersonalCategorySelect
        mode="filter"
        value=""
        onChange={vi.fn()}
        allowedCategoryIds={["c-lunch"]}
        aria-label="篩選科目"
      />,
    );

    await user.click(screen.getByRole("combobox", { name: "篩選科目" }));
    expect(
      await screen.findByRole("option", { name: "午餐 (支出)" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "月薪 (收入)" }),
    ).not.toBeInTheDocument();
  });

  it("payment mode has no 全部科目 and keeps selection controlled by props", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = renderWithClient(
      <PersonalCategorySelect
        mode="payment"
        value=""
        onChange={onChange}
        placeholder="請選擇科目"
        aria-label="支付科目"
      />,
    );

    await user.click(screen.getByRole("combobox", { name: "支付科目" }));
    expect(
      screen.queryByRole("option", { name: "全部科目" }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByRole("option", { name: "午餐 (支出)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "月薪 (收入)" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("option", { name: "月薪 (收入)" }));
    expect(onChange).toHaveBeenCalledWith("c-salary");

    rerender(
      <PersonalCategorySelect
        mode="payment"
        value="missing-id"
        onChange={onChange}
        placeholder="請選擇科目"
        aria-label="支付科目"
      />,
    );
    expect(
      screen.getByRole("combobox", { name: "支付科目" }),
    ).toHaveTextContent("請選擇科目");
  });

  it("renders extraTopOptions and triggers onChange when selected", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithClient(
      <PersonalCategorySelect
        mode="payment"
        value="__auto__"
        onChange={onChange}
        extraTopOptions={[
          { value: "__auto__", label: "投資 · 配息（送出時自動建立）" },
        ]}
        aria-label="收入科目"
      />,
    );

    const combobox = screen.getByRole("combobox", { name: "收入科目" });
    expect(combobox).toHaveTextContent("投資 · 配息（送出時自動建立）");

    await user.click(combobox);
    expect(
      await screen.findByRole("option", {
        name: "投資 · 配息（送出時自動建立）",
      }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("option", { name: "月薪 (收入)" }));
    expect(onChange).toHaveBeenCalledWith("c-salary");
  });
});

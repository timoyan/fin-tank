import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LedgerCategoryTemplatesPanel } from "@/features/manage-ledgers/ui/LedgerCategoryTemplatesPanel";
import { useFinanceStore } from "@/shared/model/finance/financeStore";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { withQueryClient } from "@/test/withQueryClient";

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: () => ({
      json: () => Promise.resolve({ ledgerCategoryTemplates: [] }),
    }),
  },
}));

vi.mock("@/shared/model/appContext", () => ({
  useCatalogSessionEnabled: () => true,
}));

describe("LedgerCategoryTemplatesPanel", () => {
  beforeEach(() => {
    useFinanceStore.getState().importState({ ...DEFAULT_STATE });
  });

  afterEach(() => {
    cleanup();
  });

  it("creates a template with ≥1 category", async () => {
    const user = userEvent.setup();
    render(withQueryClient(<LedgerCategoryTemplatesPanel />));
    await user.click(screen.getByRole("button", { name: "新增範本" }));
    await user.type(screen.getByLabelText("範本名稱"), "出差精簡");
    await user.clear(screen.getByLabelText("科目 1"));
    await user.type(screen.getByLabelText("科目 1"), "交通");
    await user.click(screen.getByRole("button", { name: "儲存" }));
    expect(screen.getByText("出差精簡")).toBeTruthy();
    expect(
      useFinanceStore
        .getState()
        .ledgerCategoryTemplates.some(
          (t) =>
            t.is_deleted !== 1 &&
            t.name === "出差精簡" &&
            t.names.includes("交通"),
        ),
    ).toBe(true);
  });

  it("rejects empty categories", async () => {
    const user = userEvent.setup();
    render(withQueryClient(<LedgerCategoryTemplatesPanel />));
    await user.click(screen.getByRole("button", { name: "新增範本" }));
    await user.type(screen.getByLabelText("範本名稱"), "空科目");
    await user.clear(screen.getByLabelText("科目 1"));
    await user.click(screen.getByRole("button", { name: "儲存" }));
    expect(screen.getByRole("status").textContent).toMatch(/科目/);
    expect(
      useFinanceStore
        .getState()
        .ledgerCategoryTemplates.filter((t) => t.is_deleted !== 1),
    ).toHaveLength(0);
  });

  it("deletes a template from the list", async () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ledgerCategoryTemplates: [
        {
          id: "tpl1",
          name: "可刪",
          names: ["餐飲"],
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    const user = userEvent.setup();
    window.confirm = () => true;
    render(withQueryClient(<LedgerCategoryTemplatesPanel />));
    expect(screen.getByText("可刪")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "刪除" }));
    expect(screen.queryByText("可刪")).toBeNull();
    expect(
      useFinanceStore
        .getState()
        .ledgerCategoryTemplates.find((t) => t.id === "tpl1")?.is_deleted,
    ).toBe(1);
  });
});

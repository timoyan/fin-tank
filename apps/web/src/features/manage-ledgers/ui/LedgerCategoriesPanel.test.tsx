import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LedgerCategoriesPanel } from "@/features/manage-ledgers/ui/LedgerCategoriesPanel";
import { useFinanceStore } from "@/shared/model/finance/financeStore";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";

const cats = [
  {
    id: "c1",
    ledger_id: "led1",
    name: "撥入",
    updated_at: 1,
    is_deleted: 0,
  },
  {
    id: "c2",
    ledger_id: "led1",
    name: "餐飲",
    updated_at: 1,
    is_deleted: 0,
  },
];

function renderPanel(opts: { isOwner: boolean }) {
  const onSaveAsTemplate = vi.fn((name: string) => {
    return useFinanceStore.getState().saveLedgerCategoryTemplate({
      id: "from_panel",
      name,
      names: cats.map((c) => c.name),
      is_deleted: 0,
    });
  });
  render(
    <LedgerCategoriesPanel
      categories={cats}
      newCatName=""
      setNewCatName={() => {}}
      editingCatId={null}
      editingCatName=""
      setEditingCatId={() => {}}
      setEditingCatName={() => {}}
      catMsg={null}
      setCatMsg={() => {}}
      onAdd={(e) => e.preventDefault()}
      onRename={() => {}}
      onDelete={() => {}}
      isOwner={opts.isOwner}
      onSaveAsTemplate={opts.isOwner ? onSaveAsTemplate : undefined}
    />,
  );
  return { onSaveAsTemplate };
}

function CategoryHarness({
  onAdd,
  onRename,
  onDelete,
}: {
  onAdd: (e: React.FormEvent) => void;
  onRename: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [newCatName, setNewCatName] = useState("");
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState("");
  return (
    <LedgerCategoriesPanel
      categories={cats}
      newCatName={newCatName}
      setNewCatName={setNewCatName}
      editingCatId={editingCatId}
      editingCatName={editingCatName}
      setEditingCatId={setEditingCatId}
      setEditingCatName={setEditingCatName}
      catMsg={null}
      setCatMsg={() => {}}
      onAdd={onAdd}
      onRename={onRename}
      onDelete={onDelete}
      isOwner
    />
  );
}

describe("LedgerCategoriesPanel", () => {
  beforeEach(() => {
    useFinanceStore.getState().importState({ ...DEFAULT_STATE });
  });

  afterEach(() => {
    cleanup();
  });

  it("owner can save-as with display order names", async () => {
    const user = userEvent.setup();
    const { onSaveAsTemplate } = renderPanel({ isOwner: true });
    await user.click(screen.getByRole("button", { name: "另存為科目範本" }));
    await user.type(screen.getByLabelText("另存範本名稱"), "沖繩常用");
    await user.click(screen.getByRole("button", { name: "儲存範本" }));
    expect(onSaveAsTemplate).toHaveBeenCalledWith("沖繩常用");
    const tpl = useFinanceStore
      .getState()
      .ledgerCategoryTemplates.find((t) => t.id === "from_panel");
    expect(tpl?.names).toEqual(["撥入", "餐飲"]);
  });

  it("non-owner does not see save-as control", () => {
    renderPanel({ isOwner: false });
    expect(screen.queryByRole("button", { name: "另存為科目範本" })).toBeNull();
  });

  it("wires add／rename／delete callbacks", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn((e: React.FormEvent) => e.preventDefault());
    const onRename = vi.fn();
    const onDelete = vi.fn();
    render(
      <CategoryHarness onAdd={onAdd} onRename={onRename} onDelete={onDelete} />,
    );

    await user.type(screen.getByLabelText("新增科目名稱"), "交通");
    await user.click(screen.getByRole("button", { name: "新增" }));
    expect(onAdd).toHaveBeenCalled();

    await user.click(screen.getAllByRole("button", { name: "刪" })[0]);
    expect(onDelete).toHaveBeenCalledWith("c1");

    await user.click(screen.getAllByRole("button", { name: "改名" })[1]);
    await user.clear(screen.getByLabelText("科目名稱"));
    await user.type(screen.getByLabelText("科目名稱"), "正餐");
    await user.click(screen.getByRole("button", { name: "存" }));
    expect(onRename).toHaveBeenCalledWith("c2");
  });
});

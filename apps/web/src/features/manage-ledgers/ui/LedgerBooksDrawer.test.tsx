import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type React from "react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LedgerBooksDrawer from "@/features/manage-ledgers/ui/LedgerBooksDrawer";
import { LedgerBooksDrawerHeader } from "@/features/manage-ledgers/ui/LedgerBooksDrawerHeader";
import { LedgerCreateLedgerForm } from "@/features/manage-ledgers/ui/LedgerCreateLedgerForm";
import { useFinanceStore } from "@/shared/model/finance/financeStore";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { withQueryClient } from "@/test/withQueryClient";

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: () => ({ json: () => Promise.resolve({}) }),
  },
}));

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => ({
    user: { id: "u1", nickname: "測試" },
    triggerSync: vi.fn(),
    isMobile: false,
  }),
  useCatalogSessionEnabled: () => true,
}));

function Harness({
  onSubmit,
  createError = null,
}: {
  onSubmit: (templateId: string) => void;
  createError?: string | null;
}) {
  const [name, setName] = useState("測試帳本");
  const [startDate, setStartDate] = useState("2026-08-01");
  const [endDate, setEndDate] = useState("");
  const [note, setNote] = useState("");
  const [categoryTemplateId, setCategoryTemplateId] = useState("");
  const [createDateError, setCreateDateError] = useState<string | null>(null);
  const templates = (useFinanceStore.getState().ledgerCategoryTemplates || [])
    .filter((t) => t.is_deleted !== 1)
    .map((t) => ({ value: t.id, label: t.name }));

  return (
    <LedgerCreateLedgerForm
      name={name}
      setName={setName}
      startDate={startDate}
      setStartDate={setStartDate}
      endDate={endDate}
      setEndDate={setEndDate}
      note={note}
      setNote={setNote}
      categoryTemplateId={categoryTemplateId}
      setCategoryTemplateId={setCategoryTemplateId}
      templateOptions={templates}
      createDateError={createDateError}
      setCreateDateError={setCreateDateError}
      createError={createError}
      onSubmit={(e: React.FormEvent) => {
        e.preventDefault();
        onSubmit(categoryTemplateId);
      }}
      onCancel={() => {}}
    />
  );
}

describe("LedgerCreateLedgerForm template apply", () => {
  beforeEach(() => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ledgerCategoryTemplates: [
        {
          id: "tpl_travel",
          name: "旅遊",
          names: ["撥入", "餐飲"],
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("submits with system default when unset", async () => {
    const user = userEvent.setup();
    let submitted: string | null = null;
    render(
      <Harness
        onSubmit={(id) => {
          submitted = id;
          const err = useFinanceStore.getState().saveLedger(
            {
              id: "led_new",
              name: "測試帳本",
              start_date: "2026-08-01",
              end_date: null,
              note: null,
              status: "open",
              owner_user_id: "u1",
              sharing_paused: 0,
              sharing_paused_at: null,
              is_deleted: 0,
            },
            {
              ownerUserId: "u1",
              categoryTemplateId: id.trim() || null,
            },
          );
          expect(err).toBeNull();
        }}
      />,
    );
    await user.click(screen.getByRole("button", { name: "建立" }));
    expect(submitted).toBe("");
    const names = useFinanceStore
      .getState()
      .ledgerCategories.filter((c) => c.ledger_id === "led_new")
      .map((c) => c.name);
    expect(names.length).toBeGreaterThan(2);
  });

  it("applies selected template names", async () => {
    const user = userEvent.setup();
    render(
      <Harness
        onSubmit={(id) => {
          useFinanceStore.getState().saveLedger(
            {
              id: "led_tpl",
              name: "套用",
              start_date: "2026-08-01",
              end_date: null,
              note: null,
              status: "open",
              owner_user_id: "u1",
              sharing_paused: 0,
              sharing_paused_at: null,
              is_deleted: 0,
            },
            { ownerUserId: "u1", categoryTemplateId: id || null },
          );
        }}
      />,
    );
    // AppSelect: open and pick 旅遊
    await user.click(screen.getByLabelText("科目範本"));
    const travel = await screen.findByRole("option", { name: "旅遊" });
    await user.click(travel);
    await user.click(screen.getByRole("button", { name: "建立" }));
    expect(
      useFinanceStore
        .getState()
        .ledgerCategories.filter((c) => c.ledger_id === "led_tpl")
        .map((c) => c.name),
    ).toEqual(["撥入", "餐飲"]);
  });

  it("shows createError when template missing and does not require selecting ledger", () => {
    render(
      <Harness
        createError="找不到所選科目範本，請重新選擇或改用系統預設"
        onSubmit={() => {}}
      />,
    );
    expect(screen.getByRole("alert").textContent).toMatch(/找不到/);
  });

  it("blocks saveLedger when template id missing from store", () => {
    const before = useFinanceStore.getState().ledgers.length;
    const err = useFinanceStore.getState().saveLedger(
      {
        id: "led_miss",
        name: "失敗",
        start_date: "2026-08-01",
        end_date: null,
        note: null,
        status: "open",
        owner_user_id: "u1",
        sharing_paused: 0,
        sharing_paused_at: null,
        is_deleted: 0,
      },
      { ownerUserId: "u1", categoryTemplateId: "deleted_tpl" },
    );
    expect(err).toMatch(/找不到/);
    expect(useFinanceStore.getState().ledgers.length).toBe(before);
  });
});

describe("LedgerBooksDrawer inline", () => {
  beforeEach(() => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ledgers: [
        {
          id: "ledger-1",
          name: "旅遊",
          start_date: "2026-01-01",
          end_date: null,
          note: null,
          status: "open",
          owner_user_id: "u1",
          sharing_paused: 0,
          sharing_paused_at: null,
          is_deleted: 0,
          updated_at: 1,
        },
      ],
      ledgerMembers: [
        {
          ledger_id: "ledger-1",
          user_id: "u1",
          role: "owner",
          nickname: "測試",
          updated_at: 1,
        },
      ],
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("renders empty inline prompt when open with no selection", () => {
    render(
      withQueryClient(
        <LedgerBooksDrawer isOpen onClose={() => {}} initialLedgerId={null} />,
      ),
    );
    expect(
      screen.getByText("請從左側選擇一筆共享帳本檢視明細。"),
    ).toBeInTheDocument();
  });

  it("renders create form when startCreating is true", () => {
    render(
      withQueryClient(
        <LedgerBooksDrawer
          isOpen
          onClose={() => {}}
          startCreating
          initialLedgerId={null}
        />,
      ),
    );
    expect(screen.getByRole("button", { name: "建立" })).toBeInTheDocument();
  });

  it("returns null when isOpen is false", () => {
    const { container } = render(
      withQueryClient(<LedgerBooksDrawer isOpen={false} onClose={() => {}} />),
    );
    expect(container.firstChild).toBeNull();
  });
});

describe("LedgerBooksDrawerHeader closed ledger reopen button", () => {
  const closedLedger = {
    id: "ledger-closed",
    name: "已關閉旅遊",
    start_date: "2026-02-01",
    end_date: "2026-02-05",
    note: null,
    status: "closed" as const,
    owner_user_id: "u1",
    sharing_paused: 0 as const,
    sharing_paused_at: null,
    is_deleted: 0 as const,
    updated_at: 10,
  };
  const members = [
    {
      ledger_id: "ledger-closed",
      user_id: "u1",
      role: "owner" as const,
      nickname: "擁有者",
      updated_at: 10,
    },
    {
      ledger_id: "ledger-closed",
      user_id: "u2",
      role: "editor" as const,
      nickname: "成員",
      updated_at: 10,
    },
  ];

  afterEach(() => {
    cleanup();
  });

  it("renders 重新開啟 for the owner on a closed ledger and hides it for non-owners", async () => {
    const user = userEvent.setup();
    const onReopenLedger = vi.fn();
    const { rerender } = render(
      <LedgerBooksDrawerHeader
        isMobile={false}
        isInline
        selectedLedger={closedLedger}
        isCreating={false}
        ledgerMembers={members}
        userId="u1"
        onClose={() => {}}
        onCloseLedger={() => {}}
        onReopenLedger={onReopenLedger}
        onBackToList={() => {}}
        onMobileBack={() => {}}
      />,
    );

    expect(screen.queryByRole("button", { name: "關閉帳本" })).toBeNull();
    const reopenBtn = screen.getByRole("button", { name: "重新開啟" });
    await user.click(reopenBtn);
    expect(onReopenLedger).toHaveBeenCalledTimes(1);

    rerender(
      <LedgerBooksDrawerHeader
        isMobile={false}
        isInline
        selectedLedger={closedLedger}
        isCreating={false}
        ledgerMembers={members}
        userId="u2"
        onClose={() => {}}
        onCloseLedger={() => {}}
        onReopenLedger={onReopenLedger}
        onBackToList={() => {}}
        onMobileBack={() => {}}
      />,
    );

    expect(screen.queryByRole("button", { name: "重新開啟" })).toBeNull();
    expect(screen.queryByRole("button", { name: "關閉帳本" })).toBeNull();
  });
});

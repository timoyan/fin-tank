import {
  act,
  cleanup,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import type React from "react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LedgerCreateLedgerForm } from "@/features/manage-ledgers/ui/LedgerCreateLedgerForm";
import { useLedgerBooksDrawerState } from "@/features/manage-ledgers/ui/useLedgerBooksDrawerState";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";
import { createQueryClientWrapper } from "@/test/withQueryClient";

const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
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

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

function HiddenSelectHarness() {
  const [name, setName] = useState("測試");
  const [startDate, setStartDate] = useState("2026-08-01");
  const [endDate, setEndDate] = useState("");
  const [note, setNote] = useState("");
  const [categoryTemplateId, setCategoryTemplateId] = useState("");
  const [createDateError, setCreateDateError] = useState<string | null>(null);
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
      templateOptions={[{ value: "tpl1", label: "旅遊" }]}
      createDateError={createDateError}
      setCreateDateError={setCreateDateError}
      createError={null}
      onSubmit={(e) => e.preventDefault()}
      onCancel={() => {}}
    />
  );
}

describe("LedgerCreateLedgerForm create path", () => {
  afterEach(() => {
    cleanup();
    document.body.style.overflow = "";
  });

  it("does not mount AppSelect HiddenSelect (no name／required) inside the form", () => {
    const { container } = render(<HiddenSelectHarness />);
    expect(container.querySelector("select")).toBeNull();
    expect(screen.getByRole("button", { name: "建立" })).toBeInTheDocument();
  });
});

describe("handleCreate with names_json templates (raw RQ)", () => {
  beforeEach(() => {
    get.mockReset();
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p === "ledgers") return jsonChain({ ledgers: [] });
      if (p === "ledger-category-templates") {
        return jsonChain({
          ledgerCategoryTemplates: [
            {
              id: "tpl1",
              name: "旅遊",
              names_json: '["餐飲","交通"]',
              updated_at: 5,
              is_deleted: 0,
            },
          ],
        });
      }
      return jsonChain({});
    });
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ledgers: [],
      ledgerCategoryTemplates: [],
    });
  });

  afterEach(() => {
    cleanup();
    document.body.style.overflow = "";
  });

  it("applies template names from names_json so saveLedger succeeds", async () => {
    const { result } = renderHook(
      () =>
        useLedgerBooksDrawerState({
          isOpen: true,
          startCreating: true,
        }),
      { wrapper: createQueryClientWrapper() },
    );

    await waitFor(() => {
      expect(
        result.current.templateOptions.some((t) => t.value === "tpl1"),
      ).toBe(true);
    });

    act(() => {
      result.current.setName("套用範本");
      result.current.setCategoryTemplateId("tpl1");
    });

    act(() => {
      result.current.handleCreate({
        preventDefault() {},
      } as unknown as React.FormEvent);
    });

    expect(result.current.createError).toBeNull();
    expect(useFinanceStore.getState().ledgers).toHaveLength(1);
    expect(
      useFinanceStore
        .getState()
        .ledgerCategories.filter((c) => c.is_deleted !== 1)
        .map((c) => c.name),
    ).toEqual(["餐飲", "交通"]);
  });
});

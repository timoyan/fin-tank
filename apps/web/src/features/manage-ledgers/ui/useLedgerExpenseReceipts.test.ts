import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LedgerExpense } from "@/shared/model/finance/types";
import { MAX_RECEIPTS_PER_EXPENSE } from "../api/receiptApi";
import { useLedgerExpenseReceipts } from "./useLedgerExpenseReceipts";

const uploadReceipt = vi.fn();
const deleteReceipt = vi.fn();
const fetchReceiptUsage = vi.fn();
const compressReceiptImage = vi.fn();

vi.mock("../api/receiptApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/receiptApi")>();
  return {
    ...actual,
    uploadReceipt: (...args: unknown[]) => uploadReceipt(...args),
    deleteReceipt: (...args: unknown[]) => deleteReceipt(...args),
    fetchReceiptUsage: (...args: unknown[]) => fetchReceiptUsage(...args),
  };
});

vi.mock("../api/compressReceiptImage", () => ({
  compressReceiptImage: (...args: unknown[]) => compressReceiptImage(...args),
}));

const editing: LedgerExpense = {
  id: "exp-1",
  ledger_id: "led-1",
  date: "2026-08-01",
  category_id: "cat-1",
  entry_type: "expense",
  amount_twd: 100,
  amount_foreign: 0,
  foreign_currency: null,
  fee_twd: 0,
  description: null,
  payer: "甲",
  payer_user_id: "u1",
  pay_splits: [{ user_id: "u1", amount_twd: 100 }],
  cost_shares: [{ user_id: "u1", amount_twd: 100 }],
  created_by: "u1",
  receipts: [],
  receipt_url: null,
  voice_note_url: null,
  source: "manual",
  settled_tx_id: null,
  updated_at: 1,
  is_deleted: 0,
};

function makeFileList(files: File[]): FileList {
  return {
    length: files.length,
    item: (i: number) => files[i] ?? null,
    [Symbol.iterator]: function* () {
      for (const f of files) yield f;
    },
    ...Object.fromEntries(files.map((f, i) => [i, f])),
  } as unknown as FileList;
}

describe("useLedgerExpenseReceipts", () => {
  const saveLedgerExpense = vi.fn();
  let receipts: LedgerExpense["receipts"];
  let setReceipts: (next: LedgerExpense["receipts"]) => void;
  let entrySource: LedgerExpense["source"];
  let setEntrySource: (s: LedgerExpense["source"]) => void;

  beforeEach(() => {
    receipts = [];
    entrySource = "manual";
    setReceipts = vi.fn((next) => {
      receipts = next;
    });
    setEntrySource = vi.fn((s) => {
      entrySource = s;
    });
    saveLedgerExpense.mockClear();
    uploadReceipt.mockReset();
    deleteReceipt.mockReset();
    fetchReceiptUsage.mockReset();
    compressReceiptImage.mockReset();
    fetchReceiptUsage.mockResolvedValue({
      year_month: "2026-09",
      used_bytes: 0,
      quota_bytes: 100_000_000,
      remaining_bytes: 100_000_000,
      receipts_enabled: true,
    });
    compressReceiptImage.mockResolvedValue({
      blob: new Blob(["x"], { type: "image/webp" }),
      contentType: "image/webp",
    });
    vi.stubGlobal("navigator", { onLine: true });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  function baseProps(
    overrides: Partial<Parameters<typeof useLedgerExpenseReceipts>[0]> = {},
  ): Parameters<typeof useLedgerExpenseReceipts>[0] {
    return {
      ledgerId: "led-1",
      expenseId: "exp-1",
      isEditing: true,
      editing,
      receipts,
      setReceipts,
      entrySource,
      setEntrySource,
      date: "2026-08-01",
      categoryId: "cat-1",
      fallbackCategoryId: "cat-1",
      entryType: "expense",
      amountTwd: "100",
      amountForeign: "",
      feeTwd: "",
      desc: "",
      isIncome: false,
      saveLedgerExpense,
      ...overrides,
    };
  }

  function renderReceiptsHook(
    overrides: Partial<Parameters<typeof useLedgerExpenseReceipts>[0]> = {},
  ) {
    return renderHook(
      (props: Parameters<typeof useLedgerExpenseReceipts>[0]) =>
        useLedgerExpenseReceipts(props),
      { initialProps: baseProps(overrides) },
    );
  }

  it("rejects upload when expense is not yet saved (not editing)", async () => {
    const { result } = renderReceiptsHook({
      isEditing: false,
      editing: null,
    });

    await act(async () => {
      await result.current.handleReceiptFiles(
        makeFileList([new File(["a"], "a.jpg", { type: "image/jpeg" })]),
      );
    });

    expect(result.current.receiptError).toMatch(/請先儲存/);
    expect(uploadReceipt).not.toHaveBeenCalled();
  });

  it("clears sticky receipt error when expenseId changes", async () => {
    const { result, rerender } = renderReceiptsHook({
      isEditing: false,
      editing: null,
      expenseId: "draft-1",
    });

    await act(async () => {
      await result.current.handleReceiptFiles(
        makeFileList([new File(["a"], "a.jpg", { type: "image/jpeg" })]),
      );
    });
    expect(result.current.receiptError).toMatch(/請先儲存/);

    rerender(baseProps({ expenseId: "exp-2" }));
    expect(result.current.receiptError).toBeNull();
  });

  it("rejects upload when offline", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    const { result } = renderReceiptsHook();

    await act(async () => {
      await result.current.handleReceiptFiles(
        makeFileList([new File(["a"], "a.jpg", { type: "image/jpeg" })]),
      );
    });

    expect(result.current.receiptError).toMatch(/需連線/);
    expect(uploadReceipt).not.toHaveBeenCalled();
  });

  it("uploads successfully and updates list via setter + save", async () => {
    uploadReceipt.mockResolvedValue({
      id: "r-new",
      content_type: "image/webp",
      updated_at: 2,
      url: "/x",
    });
    const { result } = renderReceiptsHook();

    await act(async () => {
      await result.current.handleReceiptFiles(
        makeFileList([new File(["a"], "a.jpg", { type: "image/jpeg" })]),
      );
    });

    expect(uploadReceipt).toHaveBeenCalled();
    expect(setReceipts).toHaveBeenCalledWith([
      { id: "r-new", content_type: "image/webp", updated_at: 2 },
    ]);
    expect(setEntrySource).toHaveBeenCalledWith("receipt");
    expect(saveLedgerExpense).toHaveBeenCalled();
  });

  it("cannot add when at max receipt count", async () => {
    const full = Array.from({ length: MAX_RECEIPTS_PER_EXPENSE }, (_, i) => ({
      id: `r${i}`,
      content_type: "image/webp",
      updated_at: 1,
    }));
    const { result } = renderReceiptsHook({ receipts: full });

    expect(result.current.canAddReceipt).toBe(false);

    await act(async () => {
      await result.current.handleReceiptFiles(
        makeFileList([new File(["a"], "a.jpg", { type: "image/jpeg" })]),
      );
    });

    expect(result.current.receiptError).toMatch(/最多/);
    expect(uploadReceipt).not.toHaveBeenCalled();
  });

  it("cannot add when quota remaining_bytes is 0", async () => {
    fetchReceiptUsage.mockResolvedValue({
      year_month: "2026-09",
      used_bytes: 100,
      quota_bytes: 100,
      remaining_bytes: 0,
      receipts_enabled: true,
    });
    const { result } = renderReceiptsHook();

    await act(async () => {
      // wait mount usage fetch
      await Promise.resolve();
    });

    expect(result.current.canAddReceipt).toBe(false);
  });
});

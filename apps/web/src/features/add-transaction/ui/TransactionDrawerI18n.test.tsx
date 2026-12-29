// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/shared/i18n";
import { DEFAULT_TANK_TYPES } from "@/shared/model/finance/tankTypes";
import TransactionDrawer from "./TransactionDrawer";

describe("TransactionDrawer i18n", () => {
  afterEach(async () => {
    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });
  });

  it("renders TransactionDrawer in English and switches live to zh-TW", async () => {
    await act(async () => {
      await i18n.changeLanguage("en");
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={qc}>
        <TransactionDrawer
          activeCell={{
            categoryId: "cat-1",
            categoryName: "Dining",
            month: "2026.12",
          }}
          onClose={vi.fn()}
          tanks={[]}
          categories={[]}
          transactions={[]}
          tankTypes={DEFAULT_TANK_TYPES}
          onSave={vi.fn()}
          onDelete={vi.fn()}
          onEdit={vi.fn()}
          editingTxId={null}
          onCancelEdit={vi.fn()}
          newTxDate="2026-12-29"
          setNewTxDate={vi.fn()}
          newTxDesc=""
          setNewTxDesc={vi.fn()}
          newTxAmount=""
          setNewTxAmount={vi.fn()}
          newTxTankId=""
          setNewTxTankId={vi.fn()}
          isTransferMode={false}
          setIsTransferMode={vi.fn()}
          newTxDestTankId=""
          setNewTxDestTankId={vi.fn()}
          allowPickCategory
        />
      </QueryClientProvider>,
    );

    expect(screen.getByText("📝 New Entry")).toBeInTheDocument();
    expect(screen.getByText("✨ New Detail")).toBeInTheDocument();
    expect(
      screen.getByText("Transfer mode (move funds, excluded from reports)"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    expect(
      screen.getByText("No entries for this month yet"),
    ).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });

    expect(screen.getByText("📝 新增紀錄")).toBeInTheDocument();
    expect(screen.getByText("✨ 新增明細")).toBeInTheDocument();
    expect(
      screen.getByText("轉帳模式（資產搬家，不計入試算表）"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "儲存" })).toBeInTheDocument();
    expect(screen.getByText("這個月還沒有任何明細")).toBeInTheDocument();
  });
});

// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/shared/i18n";
import { TransactionListRows } from "./TransactionListRows";

describe("TransactionListRows i18n", () => {
  afterEach(async () => {
    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });
  });

  it("renders TransactionListRows empty state and fallbacks in both locales", async () => {
    await act(async () => {
      await i18n.changeLanguage("en");
    });

    render(
      <TransactionListRows
        listedTxs={[]}
        categoryLabels={{
          nameById: new Map(),
          groupLabelByCatId: new Map(),
        }}
        tankName={new Map()}
        onEdit={vi.fn()}
      />,
    );

    expect(
      screen.getByText('No transactions yet. Tap "Record" to start.'),
    ).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });

    expect(screen.getByText("尚無流水。點「記帳」開始。")).toBeInTheDocument();
  });
});

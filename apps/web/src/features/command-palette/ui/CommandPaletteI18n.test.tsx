// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { i18n } from "@/shared/i18n";
import { filterCommands, PALETTE_COMMANDS } from "../model/commands";
import { CommandPalette } from "./CommandPalette";

describe("CommandPalette i18n", () => {
  it("preserves bilingual en + zh-TW keyword matching in both locales", async () => {
    await i18n.changeLanguage("en");
    expect(
      filterCommands(PALETTE_COMMANDS, "retirement").map((c) => c.id),
    ).toContain("nav-retirement");
    expect(filterCommands(PALETTE_COMMANDS, "退休").map((c) => c.id)).toContain(
      "nav-retirement",
    );

    await i18n.changeLanguage("zh-TW");
    expect(
      filterCommands(PALETTE_COMMANDS, "retirement").map((c) => c.id),
    ).toContain("nav-retirement");
    expect(filterCommands(PALETTE_COMMANDS, "退休").map((c) => c.id)).toContain(
      "nav-retirement",
    );
  });

  it("renders CommandPalette in en and zh-TW with live switching", async () => {
    await i18n.changeLanguage("en");
    render(
      <CommandPalette
        open
        onClose={vi.fn()}
        onNavigate={vi.fn()}
        onOpenRecord={vi.fn()}
        onOpenChat={vi.fn()}
        onOpenRates={vi.fn()}
        onSyncAll={vi.fn()}
        transactions={[]}
        categories={[]}
        fundingLocations={[]}
      />,
    );

    expect(
      screen.getByPlaceholderText(
        "Search pages, actions, or personal transactions…",
      ),
    ).toBeVisible();
    expect(screen.getByText("Navigation")).toBeVisible();
    expect(screen.getByText("Actions")).toBeVisible();
    expect(screen.getByRole("option", { name: /Retirement/ })).toBeVisible();

    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "退休" } });
    expect(screen.getByRole("option", { name: /Retirement/ })).toBeVisible();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });

    expect(
      screen.getByPlaceholderText("搜尋頁面、動作或個人流水…"),
    ).toBeVisible();
    expect(screen.getByText("導覽")).toBeVisible();
    expect(screen.getByRole("option", { name: /退休/ })).toBeVisible();
  });
});

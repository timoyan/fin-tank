import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getActiveLocale, i18n, LOCALE_STORAGE_KEY } from "@/shared/i18n";
import { applyTheme, THEME_STORAGE_KEY } from "@/shared/theme";
import { GeneralSettingsTab } from "./GeneralSettingsTab";

vi.mock("@/shared/auth/authApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/shared/auth/authApi")>();
  return {
    ...actual,
    updateThemePreference: vi.fn().mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      nickname: "N",
      theme: "deep-reservoir",
    }),
  };
});

describe("GeneralSettingsTab", () => {
  beforeEach(() => {
    window.localStorage.removeItem(THEME_STORAGE_KEY);
    applyTheme("water-drop", { persistLocal: false });
  });

  afterEach(() => {
    window.localStorage.removeItem(LOCALE_STORAGE_KEY);
    window.localStorage.removeItem(THEME_STORAGE_KEY);
  });

  it("switches UI copy live from zh-TW to en and renders Appearance section", async () => {
    const user = userEvent.setup();
    render(
      <I18nextProvider i18n={i18n}>
        <GeneralSettingsTab />
      </I18nextProvider>,
    );

    expect(screen.getByRole("heading", { name: "語言" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "外觀主題" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("theme-option-water-drop")).toBeInTheDocument();
    expect(
      screen.getByTestId("theme-option-deep-reservoir"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("theme-option-warm-paper")).toBeInTheDocument();

    const trigger = screen.getByRole("combobox", { name: "語言" });
    await user.click(trigger);
    await user.click(screen.getByRole("option", { name: "English" }));

    await waitFor(() => {
      expect(getActiveLocale()).toBe("en");
      expect(
        screen.getByRole("heading", { name: "Language" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Appearance" }),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByTestId("theme-option-deep-reservoir"));
    expect(document.documentElement.dataset.theme).toBe("deep-reservoir");
  });
});

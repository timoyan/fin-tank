import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/shared/i18n";
import { applyTheme, getActiveTheme, THEME_STORAGE_KEY } from "@/shared/theme";
import { ThemeSwitcher } from "./ThemeSwitcher";

const updateThemePreference = vi.fn();

vi.mock("@/shared/auth/authApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/shared/auth/authApi")>();
  return {
    ...actual,
    updateThemePreference: (...args: unknown[]) =>
      updateThemePreference(...args),
  };
});

function renderSwitcher() {
  return render(
    <I18nextProvider i18n={i18n}>
      <ThemeSwitcher />
    </I18nextProvider>,
  );
}

describe("ThemeSwitcher", () => {
  beforeEach(() => {
    window.localStorage.clear();
    applyTheme("water-drop", { persistLocal: false });
    updateThemePreference.mockReset();
    updateThemePreference.mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      nickname: "N",
      theme: "water-drop",
    });
  });

  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("renders three accessible preset swatch options with water-drop active by default", () => {
    renderSwitcher();

    const waterDrop = screen.getByTestId("theme-option-water-drop");
    const deepReservoir = screen.getByTestId("theme-option-deep-reservoir");
    const warmPaper = screen.getByTestId("theme-option-warm-paper");

    expect(waterDrop).toHaveAttribute("aria-pressed", "true");
    expect(deepReservoir).toHaveAttribute("aria-pressed", "false");
    expect(warmPaper).toHaveAttribute("aria-pressed", "false");
  });

  it("applies selected preset optimistically and calls updateThemePreference", async () => {
    const user = userEvent.setup();
    renderSwitcher();

    await user.click(screen.getByTestId("theme-option-deep-reservoir"));

    expect(getActiveTheme()).toBe("deep-reservoir");
    expect(document.documentElement.dataset.theme).toBe("deep-reservoir");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe(
      "deep-reservoir",
    );
    expect(screen.getByTestId("theme-option-deep-reservoir")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(updateThemePreference).toHaveBeenCalledWith("deep-reservoir");
    expect(screen.queryByTestId("theme-sync-error")).not.toBeInTheDocument();
  });

  it("keeps local theme applied and shows non-blocking error when cloud sync fails", async () => {
    updateThemePreference.mockRejectedValueOnce(new Error("Network error"));
    const user = userEvent.setup();
    renderSwitcher();

    await user.click(screen.getByTestId("theme-option-warm-paper"));

    expect(document.documentElement.dataset.theme).toBe("warm-paper");
    expect(await screen.findByTestId("theme-sync-error")).toBeInTheDocument();
  });

  it("ignores stale failure from an earlier click during rapid consecutive switches", async () => {
    let rejectFirst: (err: Error) => void = () => {};
    let resolveSecond: (value: unknown) => void = () => {};

    updateThemePreference
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectFirst = reject;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve;
          }),
      );

    const user = userEvent.setup();
    renderSwitcher();

    await user.click(screen.getByTestId("theme-option-deep-reservoir"));
    await user.click(screen.getByTestId("theme-option-warm-paper"));

    // Resolve the second (latest) request successfully, then fail the first (stale) request.
    resolveSecond({
      id: "u1",
      email: "a@b.com",
      nickname: "N",
      theme: "warm-paper",
    });
    rejectFirst(new Error("stale failure"));

    await waitFor(() => {
      expect(getActiveTheme()).toBe("warm-paper");
      expect(document.documentElement.dataset.theme).toBe("warm-paper");
    });
    expect(screen.queryByTestId("theme-sync-error")).not.toBeInTheDocument();
  });
});

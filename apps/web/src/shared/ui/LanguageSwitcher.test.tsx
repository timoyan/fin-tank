import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  getActiveLocale,
  getLocalePreference,
  i18n,
  LOCALE_STORAGE_KEY,
  setLocale,
} from "@/shared/i18n";
import { LanguageSwitcher } from "./LanguageSwitcher";

function setNavigatorLanguages(languages: readonly string[]) {
  Object.defineProperty(window.navigator, "languages", {
    configurable: true,
    value: languages,
  });
  Object.defineProperty(window.navigator, "language", {
    configurable: true,
    value: languages[0] ?? "",
  });
}

describe("LanguageSwitcher", () => {
  const originalLanguages = Object.getOwnPropertyDescriptor(
    Navigator.prototype,
    "languages",
  );
  const originalLanguage = Object.getOwnPropertyDescriptor(
    Navigator.prototype,
    "language",
  );

  beforeEach(async () => {
    window.localStorage.removeItem(LOCALE_STORAGE_KEY);
    setNavigatorLanguages(["zh-TW"]);
    await setLocale("system");
  });

  afterEach(() => {
    window.localStorage.removeItem(LOCALE_STORAGE_KEY);
    if (originalLanguages) {
      Object.defineProperty(window.navigator, "languages", originalLanguages);
    } else {
      delete (window.navigator as { languages?: readonly string[] }).languages;
    }
    if (originalLanguage) {
      Object.defineProperty(window.navigator, "language", originalLanguage);
    } else {
      delete (window.navigator as { language?: string }).language;
    }
  });

  it("defaults to system option following browser language, persists explicit selection, and reverts to system", async () => {
    const user = userEvent.setup();
    render(
      <I18nextProvider i18n={i18n}>
        <LanguageSwitcher variant="compact" />
      </I18nextProvider>,
    );

    const trigger = screen.getByRole("combobox", { name: "語言" });
    expect(trigger).toHaveTextContent("系統預設（繁體中文）");
    expect(getLocalePreference()).toBe("system");

    await user.click(trigger);
    expect(
      screen.getByRole("option", { name: "系統預設（繁體中文）" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "English" })).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "繁體中文" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "日本語" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "한국어" })).toBeInTheDocument();

    // Switch to explicit Japanese
    await user.click(screen.getByRole("option", { name: "日本語" }));
    await waitFor(() => {
      expect(getActiveLocale()).toBe("ja");
      expect(getLocalePreference()).toBe("ja");
      expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("ja");
      expect(document.documentElement.lang).toBe("ja");
    });

    // Switch to explicit Korean
    await user.click(screen.getByRole("combobox"));
    await user.click(screen.getByRole("option", { name: "한국어" }));
    await waitFor(() => {
      expect(getActiveLocale()).toBe("ko");
      expect(getLocalePreference()).toBe("ko");
      expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("ko");
      expect(document.documentElement.lang).toBe("ko");
    });

    // Switch to explicit zh-TW (same as browser locale) then back to system
    await user.click(screen.getByRole("combobox"));
    await user.click(screen.getByRole("option", { name: "繁體中文" }));
    await waitFor(() => {
      expect(getActiveLocale()).toBe("zh-TW");
      expect(getLocalePreference()).toBe("zh-TW");
      expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("zh-TW");
      expect(screen.getByRole("combobox")).toHaveTextContent("繁體中文");
    });

    await user.click(screen.getByRole("combobox"));
    await user.click(
      screen.getByRole("option", { name: "系統預設（繁體中文）" }),
    );
    await waitFor(() => {
      expect(getLocalePreference()).toBe("system");
      expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull();
      expect(getActiveLocale()).toBe("zh-TW");
      expect(screen.getByRole("combobox")).toHaveTextContent(
        "系統預設（繁體中文）",
      );
    });
  });

  it("renders rail variant in both expanded and collapsed states", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <I18nextProvider i18n={i18n}>
        <LanguageSwitcher variant="rail" collapsed={false} ariaLabel="語言" />
      </I18nextProvider>,
    );

    const expandedTrigger = screen.getByTestId("rail-language-switcher");
    expect(expandedTrigger).toHaveTextContent("系統預設（繁體中文）");

    await user.click(expandedTrigger);
    await user.click(screen.getByRole("option", { name: "English" }));
    await waitFor(() => {
      expect(getActiveLocale()).toBe("en");
      expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en");
      expect(expandedTrigger).toHaveTextContent("English");
    });

    // Collapsed mode hides label text and keeps aria-label + title
    rerender(
      <I18nextProvider i18n={i18n}>
        <LanguageSwitcher variant="rail" collapsed ariaLabel="Language" />
      </I18nextProvider>,
    );

    const collapsedTrigger = screen.getByTestId("rail-language-switcher");
    expect(collapsedTrigger).toHaveAttribute("aria-label", "Language");
    expect(collapsedTrigger).toHaveAttribute("title", "Language");
    expect(collapsedTrigger).not.toHaveTextContent("English");

    await user.click(collapsedTrigger);
    await user.click(screen.getByRole("option", { name: "System (繁體中文)" }));
    await waitFor(() => {
      expect(getLocalePreference()).toBe("system");
      expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull();
      expect(getActiveLocale()).toBe("zh-TW");
    });
  });

  it("updates the System option label on window languagechange even when an explicit locale is selected", async () => {
    const user = userEvent.setup();
    await setLocale("en");

    render(
      <I18nextProvider i18n={i18n}>
        <LanguageSwitcher variant="compact" />
      </I18nextProvider>,
    );

    const trigger = screen.getByRole("combobox", { name: "Language" });
    expect(trigger).toHaveTextContent("English");

    await user.click(trigger);
    expect(
      screen.getByRole("option", { name: "System (繁體中文)" }),
    ).toBeInTheDocument();

    setNavigatorLanguages(["ja-JP"]);
    window.dispatchEvent(new Event("languagechange"));

    await waitFor(() => {
      expect(
        screen.getByRole("option", { name: "System (日本語)" }),
      ).toBeInTheDocument();
    });
    expect(getActiveLocale()).toBe("en");
    expect(getLocalePreference()).toBe("en");
  });
});

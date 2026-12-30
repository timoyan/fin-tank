// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { getLocalePreference, LOCALE_STORAGE_KEY } from "./config";
import {
  CATALOG_LOADERS,
  getActiveLocale,
  i18n,
  initI18n,
  setLocale,
} from "./i18n";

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

describe("i18n runtime", () => {
  const originalLanguages = Object.getOwnPropertyDescriptor(
    Navigator.prototype,
    "languages",
  );
  const originalLanguage = Object.getOwnPropertyDescriptor(
    Navigator.prototype,
    "language",
  );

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
    vi.restoreAllMocks();
  });

  it("switches active locale, persists ft-locale, and updates document lang", async () => {
    const ok = await setLocale("en");
    expect(ok).toBe(true);
    expect(getActiveLocale()).toBe("en");
    expect(getLocalePreference()).toBe("en");
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en");
    expect(document.documentElement.lang).toBe("en");
    expect(i18n.t("loading", { ns: "common" })).toBe("Loading…");

    const okJa = await setLocale("ja");
    expect(okJa).toBe(true);
    expect(getActiveLocale()).toBe("ja");
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("ja");
    expect(document.documentElement.lang).toBe("ja");
    expect(i18n.t("loading", { ns: "common" })).toBe("読み込み中…");

    const okKo = await setLocale("ko");
    expect(okKo).toBe(true);
    expect(getActiveLocale()).toBe("ko");
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("ko");
    expect(document.documentElement.lang).toBe("ko");
    expect(i18n.t("loading", { ns: "common" })).toBe("불러오는 중…");

    const okBack = await setLocale("zh-TW");
    expect(okBack).toBe(true);
    expect(getActiveLocale()).toBe("zh-TW");
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("zh-TW");
    expect(document.documentElement.lang).toBe("zh-TW");
    expect(i18n.t("loading", { ns: "common" })).toBe("載入中…");
  });

  it("clears ft-locale and follows browser locale when set to 'system'", async () => {
    setNavigatorLanguages(["ja-JP"]);
    await setLocale("en");
    expect(getLocalePreference()).toBe("en");
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en");

    const ok = await setLocale("system");
    expect(ok).toBe(true);
    expect(getLocalePreference()).toBe("system");
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull();
    expect(getActiveLocale()).toBe("ja");
    expect(document.documentElement.lang).toBe("ja");
  });

  it("emits languageChanged when toggling between explicit locale and same-resolved 'system'", async () => {
    setNavigatorLanguages(["zh-TW"]);
    await setLocale("zh-TW");

    const listener = vi.fn();
    i18n.on("languageChanged", listener);
    try {
      const ok = await setLocale("system");
      expect(ok).toBe(true);
      expect(getLocalePreference()).toBe("system");
      expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull();
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith("zh-TW");
    } finally {
      i18n.off("languageChanged", listener);
    }
  });

  it("updates active locale on window languagechange when preference is 'system'", async () => {
    await initI18n();
    setNavigatorLanguages(["en-US"]);
    await setLocale("system");
    expect(getActiveLocale()).toBe("en");

    const listener = vi.fn();
    i18n.on("languageChanged", listener);
    try {
      setNavigatorLanguages(["ko-KR"]);
      window.dispatchEvent(new Event("languagechange"));
      await vi.waitFor(() => {
        expect(getActiveLocale()).toBe("ko");
        expect(document.documentElement.lang).toBe("ko");
      });
      expect(getLocalePreference()).toBe("system");
    } finally {
      i18n.off("languageChanged", listener);
    }
  });

  it("ignores window languagechange when an explicit locale is stored", async () => {
    await initI18n();
    setNavigatorLanguages(["en-US"]);
    await setLocale("ja");
    expect(getLocalePreference()).toBe("ja");

    setNavigatorLanguages(["ko-KR"]);
    window.dispatchEvent(new Event("languagechange"));
    await Promise.resolve();
    expect(getActiveLocale()).toBe("ja");
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("ja");
  });

  it("falls back to English when a key is missing in active locale", async () => {
    await setLocale("zh-TW");
    i18n.addResource("en", "common", "__testOnlyFallback", "Fallback Value");
    expect(i18n.t("__testOnlyFallback", { ns: "common" })).toBe(
      "Fallback Value",
    );
  });

  it("preserves current locale and returns false when a chunk load fails", async () => {
    await setLocale("zh-TW");
    const hasBundleSpy = vi
      .spyOn(i18n, "hasResourceBundle")
      .mockReturnValue(false);
    const originalLoader = CATALOG_LOADERS.en.common;
    CATALOG_LOADERS.en.common = () =>
      Promise.reject(new Error("Simulated offline chunk failure"));

    try {
      const ok = await setLocale("en");
      expect(ok).toBe(false);
      expect(getActiveLocale()).toBe("zh-TW");
      expect(document.documentElement.lang).toBe("zh-TW");
    } finally {
      CATALOG_LOADERS.en.common = originalLoader;
      hasBundleSpy.mockRestore();
    }
  });
});

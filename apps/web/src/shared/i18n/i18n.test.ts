// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { LOCALE_STORAGE_KEY } from "./config";
import { CATALOG_LOADERS, getActiveLocale, i18n, setLocale } from "./i18n";

describe("i18n runtime", () => {
  afterEach(() => {
    window.localStorage.removeItem(LOCALE_STORAGE_KEY);
    vi.restoreAllMocks();
  });

  it("switches active locale, persists ft-locale, and updates document lang", async () => {
    const ok = await setLocale("en");
    expect(ok).toBe(true);
    expect(getActiveLocale()).toBe("en");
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

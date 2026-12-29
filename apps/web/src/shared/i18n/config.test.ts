import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, detectInitialLocale, normalizeLocale } from "./config";

describe("normalizeLocale", () => {
  it("normalizes Traditional Chinese variants to zh-TW", () => {
    expect(normalizeLocale("zh-TW")).toBe("zh-TW");
    expect(normalizeLocale("zh-tw")).toBe("zh-TW");
    expect(normalizeLocale("zh_TW")).toBe("zh-TW");
    expect(normalizeLocale("zh-Hant")).toBe("zh-TW");
    expect(normalizeLocale("zh-Hant-TW")).toBe("zh-TW");
    expect(normalizeLocale("zh-HK")).toBe("zh-TW");
    expect(normalizeLocale("zh-MO")).toBe("zh-TW");
  });

  it("normalizes English variants to en", () => {
    expect(normalizeLocale("en")).toBe("en");
    expect(normalizeLocale("en-US")).toBe("en");
    expect(normalizeLocale("en-GB")).toBe("en");
    expect(normalizeLocale("EN_AU")).toBe("en");
  });

  it("returns null for unsupported or malformed tags", () => {
    expect(normalizeLocale("ja-JP")).toBeNull();
    expect(normalizeLocale("fr")).toBeNull();
    expect(normalizeLocale("zh-CN")).toBeNull();
    expect(normalizeLocale("")).toBeNull();
    expect(normalizeLocale("   ")).toBeNull();
    expect(normalizeLocale(null)).toBeNull();
    expect(normalizeLocale(undefined)).toBeNull();
  });
});

describe("detectInitialLocale", () => {
  it("prefers valid stored locale over navigator languages", () => {
    expect(
      detectInitialLocale({
        stored: "en",
        navigatorLanguages: ["zh-TW", "zh-Hant"],
      }),
    ).toBe("en");
    expect(
      detectInitialLocale({
        stored: "zh-Hant-TW",
        navigatorLanguages: ["en-US"],
      }),
    ).toBe("zh-TW");
  });

  it("falls back to navigator languages when stored value is missing or malformed", () => {
    expect(
      detectInitialLocale({
        stored: "invalid-locale",
        navigatorLanguages: ["ja-JP", "zh-HK", "en-US"],
      }),
    ).toBe("zh-TW");
    expect(
      detectInitialLocale({
        stored: null,
        navigatorLanguages: ["fr-FR", "en-GB"],
      }),
    ).toBe("en");
  });

  it("defaults to en when no supported locale matches", () => {
    expect(
      detectInitialLocale({
        stored: null,
        navigatorLanguages: ["ja-JP", "de-DE"],
      }),
    ).toBe(DEFAULT_LOCALE);
    expect(
      detectInitialLocale({
        stored: "",
        navigatorLanguages: [],
      }),
    ).toBe("en");
  });
});

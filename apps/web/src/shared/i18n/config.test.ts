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

  it("normalizes Japanese and Korean variants to ja and ko", () => {
    expect(normalizeLocale("ja")).toBe("ja");
    expect(normalizeLocale("ja-JP")).toBe("ja");
    expect(normalizeLocale("ja_JP")).toBe("ja");
    expect(normalizeLocale("JA-jp")).toBe("ja");
    expect(normalizeLocale("ko")).toBe("ko");
    expect(normalizeLocale("ko-KR")).toBe("ko");
    expect(normalizeLocale("ko_KR")).toBe("ko");
    expect(normalizeLocale("ko-Hang-KR")).toBe("ko");
  });

  it("returns null for unsupported or malformed tags", () => {
    expect(normalizeLocale("fr")).toBeNull();
    expect(normalizeLocale("de-DE")).toBeNull();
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
    expect(
      detectInitialLocale({
        stored: "ja-JP",
        navigatorLanguages: ["en-US"],
      }),
    ).toBe("ja");
    expect(
      detectInitialLocale({
        stored: "ko-KR",
        navigatorLanguages: ["zh-TW"],
      }),
    ).toBe("ko");
  });

  it("falls back to navigator languages when stored value is missing or malformed", () => {
    expect(
      detectInitialLocale({
        stored: "invalid-locale",
        navigatorLanguages: ["ja-JP", "zh-HK", "en-US"],
      }),
    ).toBe("ja");
    expect(
      detectInitialLocale({
        stored: null,
        navigatorLanguages: ["ko-KR", "en-US"],
      }),
    ).toBe("ko");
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
        navigatorLanguages: ["fr-FR", "de-DE"],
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

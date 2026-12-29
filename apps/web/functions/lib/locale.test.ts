import { describe, expect, it } from "vitest";
import { parseAcceptLanguage, resolveRequestLocale } from "./locale";

describe("parseAcceptLanguage", () => {
  it("defaults to en when header is missing or empty", () => {
    expect(parseAcceptLanguage(undefined)).toBe("en");
    expect(parseAcceptLanguage(null)).toBe("en");
    expect(parseAcceptLanguage("")).toBe("en");
    expect(parseAcceptLanguage("   ")).toBe("en");
  });

  it("maps English and Traditional Chinese tags", () => {
    expect(parseAcceptLanguage("en")).toBe("en");
    expect(parseAcceptLanguage("en-US")).toBe("en");
    expect(parseAcceptLanguage("en_GB")).toBe("en");
    expect(parseAcceptLanguage("zh-TW")).toBe("zh-TW");
    expect(parseAcceptLanguage("zh_tw")).toBe("zh-TW");
    expect(parseAcceptLanguage("zh-Hant")).toBe("zh-TW");
    expect(parseAcceptLanguage("zh-Hant-TW")).toBe("zh-TW");
    expect(parseAcceptLanguage("zh-HK")).toBe("zh-TW");
    expect(parseAcceptLanguage("zh-MO")).toBe("zh-TW");
  });

  it("respects q weights and preserves order on ties", () => {
    expect(parseAcceptLanguage("fr-FR,zh-TW;q=0.8,en;q=0.9")).toBe("en");
    expect(parseAcceptLanguage("en;q=0.5,zh-TW;q=0.9")).toBe("zh-TW");
    expect(parseAcceptLanguage("zh-TW;q=0.8,en;q=0.8")).toBe("zh-TW");
    expect(parseAcceptLanguage("en;q=0.8,zh-TW;q=0.8")).toBe("en");
  });

  it("ignores q=0 and invalid q entries", () => {
    expect(parseAcceptLanguage("zh-TW;q=0,en;q=0.5")).toBe("en");
    expect(parseAcceptLanguage("zh-TW;q=invalid,en;q=0.4")).toBe("en");
    expect(parseAcceptLanguage("zh-TW;q=,en;q=0.4")).toBe("en");
    expect(parseAcceptLanguage("zh-TW;q=2.0")).toBe("en");
    expect(parseAcceptLanguage("ja-JP,fr-FR")).toBe("en");
  });
});

describe("resolveRequestLocale", () => {
  it("reads Accept-Language header from Request", () => {
    const zhReq = new Request("https://fin-tank.local/api/chat", {
      headers: { "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8" },
    });
    expect(resolveRequestLocale(zhReq)).toBe("zh-TW");

    const enReq = new Request("https://fin-tank.local/api/chat", {
      headers: { "Accept-Language": "en-US,en;q=0.9" },
    });
    expect(resolveRequestLocale(enReq)).toBe("en");

    const plainReq = new Request("https://fin-tank.local/api/chat");
    expect(resolveRequestLocale(plainReq)).toBe("en");
  });
});

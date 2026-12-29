import { describe, expect, it } from "vitest";
import { i18n } from "@/shared/i18n";
import { resolveApiErrorMessage } from "./apiErrorCode";

describe("resolveApiErrorMessage", () => {
  it("translates recognized error code in zh-TW and en", async () => {
    await i18n.changeLanguage("zh-TW");
    expect(
      resolveApiErrorMessage(
        { code: "invalid_credentials", error: "Invalid email or password" },
        "Fallback",
      ),
    ).toBe("信箱或密碼不正確。");

    await i18n.changeLanguage("en");
    expect(
      resolveApiErrorMessage(
        { code: "invalid_credentials", error: "Invalid email or password" },
        "Fallback",
      ),
    ).toBe("Invalid email or password.");
  });

  it("falls back to server error string for unknown or missing code", async () => {
    await i18n.changeLanguage("en");
    expect(
      resolveApiErrorMessage(
        { code: "some_future_code", error: "Custom server message" },
        "Fallback",
      ),
    ).toBe("Custom server message");
    expect(resolveApiErrorMessage({ error: "Only message" }, "Fallback")).toBe(
      "Only message",
    );
  });

  it("falls back to caller fallback when both code and error are missing", () => {
    expect(resolveApiErrorMessage(null, "Fallback message")).toBe(
      "Fallback message",
    );
    expect(resolveApiErrorMessage(undefined, "Fallback message")).toBe(
      "Fallback message",
    );
    expect(resolveApiErrorMessage({ error: "   " }, "Fallback message")).toBe(
      "Fallback message",
    );
  });
});

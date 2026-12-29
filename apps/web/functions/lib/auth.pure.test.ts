import { describe, expect, it } from "vitest";
/** @vitest-environment node */
import {
  clearSessionCookieHeader,
  hashPassword,
  isHttps,
  normalizeEmail,
  normalizeNickname,
  parseCookies,
  sessionCookieHeader,
  sessionTokenFromCookie,
  verifyPassword,
} from "./auth";

describe("functions/lib/auth pure helpers", () => {
  it("normalizeEmail and normalizeNickname", () => {
    expect(normalizeEmail("  Foo@Bar.COM ")).toBe("foo@bar.com");
    expect(normalizeNickname("  Alice  ", "x@y.com")).toBe("Alice");
    expect(normalizeNickname("", "bob@y.com")).toBe("bob");
    expect(normalizeNickname("x".repeat(40), "carol@y.com")).toBe("carol");
  });

  it("parseCookies decodes values", () => {
    const req = new Request("http://localhost/", {
      headers: {
        Cookie: "fin_tank_session=abc%20123; other=1",
      },
    });
    expect(parseCookies(req)).toEqual({
      fin_tank_session: "abc 123",
      other: "1",
    });
  });

  it("session cookie headers and isHttps", () => {
    expect(sessionCookieHeader("tok", 60, true)).toContain("Secure");
    expect(sessionCookieHeader("tok", 60, false)).not.toContain("Secure");
    expect(clearSessionCookieHeader(true)).toContain("Max-Age=0");
    expect(isHttps(new Request("https://example.com/"))).toBe(true);
    expect(
      isHttps(
        new Request("http://example.com/", {
          headers: { "X-Forwarded-Proto": "https" },
        }),
      ),
    ).toBe(true);
    expect(isHttps(new Request("http://example.com/"))).toBe(false);
  });

  it("hashPassword and verifyPassword round-trip using scrypt", async () => {
    const stored = await hashPassword("secret-pass");
    expect(stored.startsWith("scrypt$16384$8$1$")).toBe(true);
    await expect(verifyPassword("secret-pass", stored)).resolves.toBe(true);
    await expect(verifyPassword("wrong-pass", stored)).resolves.toBe(false);
  });

  it("verifyPassword rejects malformed stored hashes", async () => {
    await expect(verifyPassword("x", "not-a-hash")).resolves.toBe(false);
    await expect(verifyPassword("x", "bcrypt$1$ab$cd")).resolves.toBe(false);
  });

  it("sessionTokenFromCookie reads cookie only and ignores Bearer", () => {
    const both = new Request("http://localhost/", {
      headers: {
        Cookie: "fin_tank_session=cookie-tok",
        Authorization: "Bearer header-tok",
      },
    });
    expect(sessionTokenFromCookie(both)).toBe("cookie-tok");
    expect(
      sessionTokenFromCookie(
        new Request("http://localhost/", {
          headers: { Authorization: "Bearer header-tok" },
        }),
      ),
    ).toBeNull();
  });
});

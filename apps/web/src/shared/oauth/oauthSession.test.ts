import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  consumeOAuthAuthorizeReturn,
  OAUTH_RETURN_KEY,
  peekOAuthAuthorizeReturn,
} from "@/shared/oauth/oauthSession";

describe("oauthSession return validation", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it("accepts exact /oauth/authorize path with query string", () => {
    const value = "/oauth/authorize?client_id=c1&state=s1";
    sessionStorage.setItem(OAUTH_RETURN_KEY, value);

    expect(peekOAuthAuthorizeReturn()).toBe(value);
    expect(sessionStorage.getItem(OAUTH_RETURN_KEY)).toBe(value);
    expect(consumeOAuthAuthorizeReturn()).toBe(value);
    expect(sessionStorage.getItem(OAUTH_RETURN_KEY)).toBeNull();
  });

  it("strips hash fragment when normalizing /oauth/authorize URL", () => {
    sessionStorage.setItem(
      OAUTH_RETURN_KEY,
      "/oauth/authorize?client_id=c1#frag",
    );

    expect(peekOAuthAuthorizeReturn()).toBe("/oauth/authorize?client_id=c1");
    expect(consumeOAuthAuthorizeReturn()).toBe("/oauth/authorize?client_id=c1");
  });

  it.each([
    ["empty string", ""],
    ["prefix bypass (suffix)", "/oauth/authorizeEvil"],
    ["prefix bypass (subpath)", "/oauth/authorize/extra"],
    ["external URL", "https://evil.example/oauth/authorize"],
    ["protocol-relative URL", "//evil.example/oauth/authorize"],
    ["backslash", "/oauth/authorize\\@evil.example"],
    ["control char LF", "/oauth/authorize?a=1\nb=2"],
    ["control char NUL", "/oauth/authorize?a=1\x00b=2"],
    ["control char DEL", "/oauth/authorize?a=1\x7fb=2"],
  ])("rejects %s and clears key on consume", (_label, payload) => {
    sessionStorage.setItem(OAUTH_RETURN_KEY, payload);

    expect(peekOAuthAuthorizeReturn()).toBeNull();
    expect(consumeOAuthAuthorizeReturn()).toBeNull();
    expect(sessionStorage.getItem(OAUTH_RETURN_KEY)).toBeNull();
  });
});

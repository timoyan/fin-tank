import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useOAuthAuthorizeReturn } from "@/app/useOAuthAuthorizeReturn";

const OAUTH_RETURN_KEY = "fin_tank_oauth_authorize_return";

describe("useOAuthAuthorizeReturn", () => {
  afterEach(() => {
    cleanup();
    sessionStorage.clear();
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    sessionStorage.clear();
  });

  it("stashes when unauthenticated on /oauth/authorize", () => {
    vi.stubGlobal("location", {
      pathname: "/oauth/authorize",
      search: "?client_id=c1",
      assign: vi.fn(),
    });

    renderHook(() =>
      useOAuthAuthorizeReturn({
        user: null,
        authReady: true,
        onAuthenticated: vi.fn(),
      }),
    );

    expect(sessionStorage.getItem(OAUTH_RETURN_KEY)).toBe(
      "/oauth/authorize?client_id=c1",
    );
  });

  it("assigns consumed return after login", async () => {
    sessionStorage.setItem(OAUTH_RETURN_KEY, "/oauth/authorize?client_id=c1");
    const assign = vi.fn();
    vi.stubGlobal("location", {
      pathname: "/",
      search: "",
      assign,
    });
    const onAuthenticated = vi.fn().mockResolvedValue(undefined);

    const { result } = renderHook(() =>
      useOAuthAuthorizeReturn({
        user: null,
        authReady: true,
        onAuthenticated,
      }),
    );

    await act(async () => {
      await result.current.handleAuthenticated({
        id: "u1",
        email: "a@b.com",
        nickname: "N",
      });
    });

    expect(onAuthenticated).toHaveBeenCalled();
    expect(assign).toHaveBeenCalledWith("/oauth/authorize?client_id=c1");
    expect(sessionStorage.getItem(OAUTH_RETURN_KEY)).toBeNull();
  });

  it("does not assign when there is no return", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", {
      pathname: "/",
      search: "",
      assign,
    });
    const onAuthenticated = vi.fn().mockResolvedValue(undefined);

    const { result } = renderHook(() =>
      useOAuthAuthorizeReturn({
        user: null,
        authReady: true,
        onAuthenticated,
      }),
    );

    await act(async () => {
      await result.current.handleAuthenticated({
        id: "u1",
        email: "a@b.com",
        nickname: "N",
      });
    });

    expect(onAuthenticated).toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });

  it("clears stale OAUTH_RETURN_KEY when authenticated on /oauth/authorize without redirecting", () => {
    sessionStorage.setItem(OAUTH_RETURN_KEY, "/oauth/authorize?client_id=c1");
    const assign = vi.fn();
    vi.stubGlobal("location", {
      pathname: "/oauth/authorize",
      search: "?client_id=c1",
      assign,
    });

    renderHook(() =>
      useOAuthAuthorizeReturn({
        user: { id: "u1", email: "a@b.com", nickname: "N" },
        authReady: true,
        onAuthenticated: vi.fn(),
      }),
    );

    expect(assign).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(OAUTH_RETURN_KEY)).toBeNull();
  });

  it("redirects to stashed /oauth/authorize URL when authenticated on / (post-OIDC fallback)", () => {
    sessionStorage.setItem(OAUTH_RETURN_KEY, "/oauth/authorize?client_id=c1");
    const assign = vi.fn();
    vi.stubGlobal("location", {
      pathname: "/",
      search: "",
      assign,
    });

    renderHook(() =>
      useOAuthAuthorizeReturn({
        user: { id: "u1", email: "a@b.com", nickname: "N" },
        authReady: true,
        onAuthenticated: vi.fn(),
      }),
    );

    expect(assign).toHaveBeenCalledWith("/oauth/authorize?client_id=c1");
    expect(sessionStorage.getItem(OAUTH_RETURN_KEY)).toBeNull();
  });

  it("ignores invalid external URL in sessionStorage when authenticated on /", () => {
    sessionStorage.setItem(OAUTH_RETURN_KEY, "https://evil.example/phish");
    const assign = vi.fn();
    vi.stubGlobal("location", {
      pathname: "/",
      search: "",
      assign,
    });

    renderHook(() =>
      useOAuthAuthorizeReturn({
        user: { id: "u1", email: "a@b.com", nickname: "N" },
        authReady: true,
        onAuthenticated: vi.fn().mockResolvedValue(undefined),
      }),
    );

    expect(assign).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(OAUTH_RETURN_KEY)).toBeNull();
  });

  it("ignores invalid protocol-relative URL in sessionStorage on handleAuthenticated", async () => {
    sessionStorage.setItem(OAUTH_RETURN_KEY, "//evil.example/oauth/authorize");
    const assign = vi.fn();
    vi.stubGlobal("location", {
      pathname: "/",
      search: "",
      assign,
    });

    const { result } = renderHook(() =>
      useOAuthAuthorizeReturn({
        user: null,
        authReady: true,
        onAuthenticated: vi.fn().mockResolvedValue(undefined),
      }),
    );

    await act(async () => {
      await result.current.handleAuthenticated({
        id: "u1",
        email: "a@b.com",
        nickname: "N",
      });
    });

    expect(assign).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(OAUTH_RETURN_KEY)).toBeNull();
  });
});

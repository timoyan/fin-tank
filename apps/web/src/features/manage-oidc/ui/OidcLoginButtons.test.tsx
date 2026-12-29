import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OidcLoginButtons } from "@/features/manage-oidc/ui/OidcLoginButtons";
import { OAUTH_RETURN_KEY } from "@/shared/oauth/oauthSession";

describe("OidcLoginButtons", () => {
  const providers = [{ id: "google", label: "Google" }];

  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    sessionStorage.clear();
    vi.unstubAllGlobals();
  });

  it("uses redirect=/ when no OAuth return is stashed", () => {
    const assign = vi.fn();
    vi.stubGlobal("location", {
      pathname: "/",
      search: "",
      assign,
    });

    render(<OidcLoginButtons providers={providers} />);
    fireEvent.click(screen.getByTestId("oidc-login-google"));

    expect(assign).toHaveBeenCalledTimes(1);
    const url = new URL(assign.mock.calls[0][0], "https://fin-tank.test");
    expect(url.pathname).toBe("/api/auth/oidc/google/start");
    expect(url.searchParams.get("intent")).toBe("sign_in");
    expect(url.searchParams.get("redirect")).toBe("/");
  });

  it("passes stashed /oauth/authorize URL as redirect and preserves sessionStorage key on click", () => {
    const returnUrl = "/oauth/authorize?client_id=c1&state=s1";
    sessionStorage.setItem(OAUTH_RETURN_KEY, returnUrl);
    const assign = vi.fn();
    vi.stubGlobal("location", {
      pathname: "/oauth/authorize",
      search: "?client_id=c1&state=s1",
      assign,
    });

    render(<OidcLoginButtons providers={providers} />);
    fireEvent.click(screen.getByTestId("oidc-login-google"));

    expect(assign).toHaveBeenCalledTimes(1);
    const url = new URL(assign.mock.calls[0][0], "https://fin-tank.test");
    expect(url.pathname).toBe("/api/auth/oidc/google/start");
    expect(url.searchParams.get("intent")).toBe("sign_in");
    expect(url.searchParams.get("redirect")).toBe(returnUrl);
    expect(sessionStorage.getItem(OAUTH_RETURN_KEY)).toBe(returnUrl);
  });

  it("falls back to redirect=/ when stashed OAuth return is invalid", () => {
    sessionStorage.setItem(OAUTH_RETURN_KEY, "/oauth/authorizeEvil");
    const assign = vi.fn();
    vi.stubGlobal("location", {
      pathname: "/",
      search: "",
      assign,
    });

    render(<OidcLoginButtons providers={providers} />);
    fireEvent.click(screen.getByTestId("oidc-login-google"));

    expect(assign).toHaveBeenCalledTimes(1);
    const url = new URL(assign.mock.calls[0][0], "https://fin-tank.test");
    expect(url.pathname).toBe("/api/auth/oidc/google/start");
    expect(url.searchParams.get("intent")).toBe("sign_in");
    expect(url.searchParams.get("redirect")).toBe("/");
  });
});

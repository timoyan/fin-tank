import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HTTPError } from "ky";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PasskeyLoginButton } from "./PasskeyLoginButton";

const mockBrowserSupportsWebAuthn = vi.fn();
const mockStartAuthentication = vi.fn();

vi.mock("@simplewebauthn/browser", () => ({
  browserSupportsWebAuthn: () => mockBrowserSupportsWebAuthn(),
  startAuthentication: (...args: unknown[]) => mockStartAuthentication(...args),
}));

const mockRequestLoginOptions = vi.fn();
const mockVerifyLogin = vi.fn();

vi.mock("@/shared/auth/passkeyApi", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/shared/auth/passkeyApi")>();
  return {
    ...actual,
    requestPasskeyLoginOptions: (...args: unknown[]) =>
      mockRequestLoginOptions(...args),
    verifyPasskeyLogin: (...args: unknown[]) => mockVerifyLogin(...args),
  };
});

describe("PasskeyLoginButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockBrowserSupportsWebAuthn.mockReturnValue(true);
  });

  afterEach(() => {
    cleanup();
  });

  it("renders nothing when browser does not support WebAuthn", () => {
    mockBrowserSupportsWebAuthn.mockReturnValue(false);
    const { container } = render(
      <PasskeyLoginButton onAuthenticated={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("calls onAuthenticated on successful Passkey login", async () => {
    const user = userEvent.setup();
    const onAuthenticated = vi.fn();
    const authUser = {
      id: "usr_1",
      email: "a@example.com",
      nickname: "Tester",
    };

    mockRequestLoginOptions.mockResolvedValue({
      challengeId: "wac_login",
      options: { challenge: "xyz" },
    });
    mockStartAuthentication.mockResolvedValue({ id: "cred_1" });
    mockVerifyLogin.mockResolvedValue(authUser);

    render(<PasskeyLoginButton onAuthenticated={onAuthenticated} />);
    await user.click(screen.getByTestId("passkey-login-button"));

    expect(onAuthenticated).toHaveBeenCalledWith(authUser);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("resets calmly without role=alert when user cancels ceremony", async () => {
    const user = userEvent.setup();
    mockRequestLoginOptions.mockResolvedValue({
      challengeId: "wac_login",
      options: { challenge: "xyz" },
    });
    const abortErr = new Error("Aborted");
    abortErr.name = "NotAllowedError";
    mockStartAuthentication.mockRejectedValue(abortErr);

    render(<PasskeyLoginButton onAuthenticated={vi.fn()} />);
    await user.click(screen.getByTestId("passkey-login-button"));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("displays role=alert on server 401 or 429 error", async () => {
    const user = userEvent.setup();
    const res = new Response(JSON.stringify({ error: "Too many" }), {
      status: 429,
      headers: { "Content-Type": "application/json" },
    });
    const httpErr = new HTTPError(
      res,
      new Request("http://localhost/api/auth/passkey/login/options"),
      {} as never,
    );
    mockRequestLoginOptions.mockRejectedValue(httpErr);

    render(<PasskeyLoginButton onAuthenticated={vi.fn()} />);
    await user.click(screen.getByTestId("passkey-login-button"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "嘗試次數過多，請稍後再試",
    );
  });
});

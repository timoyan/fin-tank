import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HTTPError } from "ky";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "@/pages/login";

function httpError(status: number, body: unknown): HTTPError {
  const request = new Request("http://localhost/api/auth/resend-verification", {
    method: "POST",
  });
  const response = new Response(JSON.stringify(body), { status });
  return new HTTPError(response, request, { method: "POST" } as never);
}

const loginRequest = vi.fn();
const registerRequest = vi.fn();
const forgotPasswordRequest = vi.fn();
const authErrorMessage = vi.fn();
const fetchRegisterConfig = vi.fn();
const resendVerificationRequest = vi.fn();

vi.mock("@/shared/auth/authApi", () => ({
  loginRequest: (...args: unknown[]) => loginRequest(...args),
  registerRequest: (...args: unknown[]) => registerRequest(...args),
  forgotPasswordRequest: (...args: unknown[]) => forgotPasswordRequest(...args),
  authErrorMessage: (...args: unknown[]) => authErrorMessage(...args),
  fetchRegisterConfig: (...args: unknown[]) => fetchRegisterConfig(...args),
  resendVerificationRequest: (...args: unknown[]) =>
    resendVerificationRequest(...args),
}));

describe("LoginPage", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    loginRequest.mockReset();
    registerRequest.mockReset();
    forgotPasswordRequest.mockReset();
    authErrorMessage.mockReset();
    fetchRegisterConfig.mockReset();
    resendVerificationRequest.mockReset();
    fetchRegisterConfig.mockResolvedValue({
      mode: "open",
      bootstrap_open: false,
    });
  });

  it("calls onAuthenticated after successful login", async () => {
    const user = userEvent.setup();
    const onAuthenticated = vi.fn();
    const me = {
      id: "u1",
      email: "a@b.com",
      nickname: "A",
      created_at: 1,
    };
    loginRequest.mockResolvedValue(me);

    render(<LoginPage onAuthenticated={onAuthenticated} />);

    await user.type(screen.getByLabelText(/^Email$/i), "a@b.com");
    await user.type(screen.getByLabelText(/密碼/), "password1");
    await user.click(screen.getByRole("button", { name: "登入" }));

    await waitFor(() => {
      expect(onAuthenticated).toHaveBeenCalledWith(me);
    });
    expect(loginRequest).toHaveBeenCalledWith("a@b.com", "password1");
  });

  it("offers resend verification without a special login error", async () => {
    const user = userEvent.setup();
    resendVerificationRequest.mockResolvedValue(undefined);

    render(<LoginPage onAuthenticated={vi.fn()} />);

    const resend = screen.getByRole("button", { name: "重發驗證信" });
    expect(resend).toBeDisabled();
    await user.type(screen.getByLabelText(/^Email$/i), "  a@b.com  ");
    await user.click(resend);

    await waitFor(() => {
      expect(resendVerificationRequest).toHaveBeenCalledWith("a@b.com");
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "若此信箱尚未驗證，我們已寄出驗證信。",
    );
  });

  it("replaces the login alert when resend starts", async () => {
    const user = userEvent.setup();
    loginRequest.mockRejectedValue(new Error("bad"));
    authErrorMessage.mockResolvedValue("帳號或密碼錯誤");
    let resolveResend: () => void = () => {};
    resendVerificationRequest.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveResend = resolve;
        }),
    );

    render(<LoginPage onAuthenticated={vi.fn()} />);
    await user.type(screen.getByLabelText(/^Email$/i), "a@b.com");
    await user.type(screen.getByLabelText(/密碼/), "password1");
    await user.click(screen.getByRole("button", { name: "登入" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "帳號或密碼錯誤",
    );

    await user.click(screen.getByRole("button", { name: "重發驗證信" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "正在寄出驗證信…",
    );
    expect(screen.queryByText("帳號或密碼錯誤")).not.toBeInTheDocument();

    await act(async () => {
      resolveResend();
    });
  });

  it("shows the attempt-limit copy when resend is rate limited", async () => {
    const user = userEvent.setup();
    resendVerificationRequest.mockRejectedValue(
      httpError(429, { error: "Too many attempts; try again later" }),
    );

    render(<LoginPage onAuthenticated={vi.fn()} />);
    await user.type(screen.getByLabelText(/^Email$/i), "a@b.com");
    await user.click(screen.getByRole("button", { name: "重發驗證信" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("嘗試次數過多，請稍後再試");
    // jsdom drops unresolved custom properties from computed style, so read
    // the inline declaration the component actually sets.
    expect((alert as HTMLElement).style.background).toBe(
      "var(--ft-danger-soft)",
    );
    expect((alert as HTMLElement).style.border).toBe(
      "1px solid var(--ft-danger-border)",
    );
  });

  it("shows an inline error when resend fails", async () => {
    const user = userEvent.setup();
    resendVerificationRequest.mockRejectedValue(new Error("offline"));

    render(<LoginPage onAuthenticated={vi.fn()} />);
    await user.type(screen.getByLabelText(/^Email$/i), "a@b.com");
    await user.click(screen.getByRole("button", { name: "重發驗證信" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "發送失敗，請稍後再試",
    );
  });

  it("ignores a second resend click while the request is in flight", async () => {
    const user = userEvent.setup();
    let resolveResend: () => void = () => {};
    resendVerificationRequest.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveResend = resolve;
        }),
    );

    render(<LoginPage onAuthenticated={vi.fn()} />);
    await user.type(screen.getByLabelText(/^Email$/i), "a@b.com");
    const resend = screen.getByRole("button", { name: "重發驗證信" });
    await user.click(resend);

    await waitFor(() => {
      expect(resend).toBeDisabled();
    });
    expect(screen.getByRole("button", { name: "重發驗證信" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "登入" })).toBeDisabled();
    expect(screen.getByTestId("toggle-forgot-password")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "還沒有帳號？註冊" }),
    ).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("正在寄出驗證信…");
    expect(resendVerificationRequest).toHaveBeenCalledTimes(1);

    await user.click(resend);
    expect(resendVerificationRequest).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveResend();
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "若此信箱尚未驗證，我們已寄出驗證信。",
    );
  });

  it("shows role=alert when login fails", async () => {
    const user = userEvent.setup();
    loginRequest.mockRejectedValue(new Error("bad"));
    authErrorMessage.mockResolvedValue("帳號或密碼錯誤");

    render(<LoginPage onAuthenticated={vi.fn()} />);

    await user.type(screen.getByLabelText(/^Email$/i), "a@b.com");
    await user.type(screen.getByLabelText(/密碼/), "password1");
    await user.click(screen.getByRole("button", { name: "登入" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "帳號或密碼錯誤",
    );
  });

  it("shows nickname field when switching to register", async () => {
    const user = userEvent.setup();
    render(<LoginPage onAuthenticated={vi.fn()} />);

    expect(screen.queryByLabelText(/暱稱/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "還沒有帳號？註冊" }));

    expect(screen.getByLabelText(/暱稱/)).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "註冊" }),
    ).toBeInTheDocument();
  });

  it("disables submit and ignores a second click while login is in flight", async () => {
    const user = userEvent.setup();
    let resolveLogin: (value: {
      id: string;
      email: string;
      nickname: string;
      created_at: number;
    }) => void = () => {};
    loginRequest.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLogin = resolve;
        }),
    );

    render(<LoginPage onAuthenticated={vi.fn()} />);

    await user.type(screen.getByLabelText(/^Email$/i), "a@b.com");
    await user.type(screen.getByLabelText(/密碼/), "password1");
    await user.click(screen.getByRole("button", { name: "登入" }));

    const pending = await screen.findByRole("button", { name: "處理中…" });
    expect(pending).toBeDisabled();
    expect(loginRequest).toHaveBeenCalledTimes(1);

    await user.click(pending);
    expect(loginRequest).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveLogin({
        id: "u1",
        email: "a@b.com",
        nickname: "A",
        created_at: 1,
      });
    });
  });

  it("clears login error when switching to register", async () => {
    const user = userEvent.setup();
    loginRequest.mockRejectedValue(new Error("bad"));
    authErrorMessage.mockResolvedValue("帳號或密碼錯誤");

    render(<LoginPage onAuthenticated={vi.fn()} />);

    await user.type(screen.getByLabelText(/^Email$/i), "a@b.com");
    await user.type(screen.getByLabelText(/密碼/), "password1");
    await user.click(screen.getByRole("button", { name: "登入" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "帳號或密碼錯誤",
    );

    await user.click(screen.getByRole("button", { name: "還沒有帳號？註冊" }));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("forgot-password shows generic success copy", async () => {
    const user = userEvent.setup();
    forgotPasswordRequest.mockResolvedValue(undefined);
    render(<LoginPage onAuthenticated={vi.fn()} />);
    await user.click(screen.getByTestId("toggle-forgot-password"));
    await user.type(screen.getByLabelText(/^Email$/i), "a@b.com");
    await user.click(screen.getByRole("button", { name: "寄出重設連結" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "若此 Email 有帳號，我們已寄出重設連結。",
    );
    expect(forgotPasswordRequest).toHaveBeenCalledWith("a@b.com");
  });

  it("uses at mode in login and always mode in register with dropdown completion", async () => {
    const user = userEvent.setup();
    render(<LoginPage onAuthenticated={vi.fn()} />);

    const emailInput = screen.getByLabelText(/^Email$/i) as HTMLInputElement;
    await user.type(emailInput, "alice");
    expect(
      screen.queryByRole("listbox", { name: "常用信箱網域建議" }),
    ).toBeNull();

    await user.type(emailInput, "@");
    expect(
      screen.getByRole("option", { name: "alice@gmail.com" }),
    ).toHaveTextContent("alice@gmail.com");

    // Switch to register mode -> always mode shows dropdown before @; ArrowDown + Enter completes without submitting
    await user.clear(emailInput);
    await user.click(screen.getByRole("button", { name: "還沒有帳號？註冊" }));

    const regEmail = screen.getByLabelText(/^Email$/i) as HTMLInputElement;
    await user.type(regEmail, "bob");
    expect(
      screen.getByRole("option", { name: "bob@gmail.com" }),
    ).toBeInTheDocument();
    await user.keyboard("{ArrowDown}{Enter}");
    expect(regEmail.value).toBe("bob@gmail.com");
    expect(registerRequest).not.toHaveBeenCalled();
  });

  it("hides OIDC login buttons when unconfigured and renders Google when configured", async () => {
    const { unmount } = render(<LoginPage onAuthenticated={vi.fn()} />);
    await waitFor(() => {
      expect(fetchRegisterConfig).toHaveBeenCalled();
    });
    expect(screen.queryByTestId("oidc-login-google")).not.toBeInTheDocument();
    unmount();

    fetchRegisterConfig.mockResolvedValue({
      mode: "open",
      bootstrap_open: false,
      oidc_providers: [{ id: "google", label: "Google" }],
    });
    render(<LoginPage onAuthenticated={vi.fn()} />);
    expect(await screen.findByTestId("oidc-login-google")).toHaveTextContent(
      "使用 Google 登入",
    );
  });

  it("renders neutral collision banner when redirected with oidc=link_required", () => {
    const prevUrl = window.location.href;
    window.history.replaceState({}, "", "/login?oidc=link_required");
    try {
      render(<LoginPage onAuthenticated={vi.fn()} />);
      expect(screen.getByTestId("oidc-login-banner")).toHaveTextContent(
        "此 Email 已註冊。請在此瀏覽器使用既有登入方式登入",
      );
    } finally {
      window.history.replaceState({}, "", prevUrl);
    }
  });

  it("switches UI copy live to English via the compact LanguageSwitcher", async () => {
    const user = userEvent.setup();
    render(<LoginPage onAuthenticated={vi.fn()} />);

    expect(screen.getByRole("button", { name: "登入" })).toBeInTheDocument();

    const langTrigger = screen.getByRole("combobox", { name: "語言" });
    await user.click(langTrigger);
    await user.click(screen.getByRole("option", { name: "English" }));

    expect(
      await screen.findByRole("button", { name: "Sign in" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Sign in to sync your personal ledger"),
    ).toBeInTheDocument();
  });
});

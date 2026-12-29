import { HTTPError } from "ky";
import type React from "react";
import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { OidcLoginButtons } from "@/features/manage-oidc";
import { PasskeyLoginButton } from "@/features/manage-passkeys";
import {
  type AuthUser,
  authErrorMessage,
  fetchRegisterConfig,
  forgotPasswordRequest,
  loginRequest,
  type RegisterConfig,
  registerRequest,
  resendVerificationRequest,
} from "@/shared/auth/authApi";
import { oidcCallbackErrorMessage } from "@/shared/auth/oidcApi";
import { EmailInput } from "@/shared/ui/EmailInput";
import { authFieldStyle } from "@/shared/ui/panelControlStyles";

type Mode = "login" | "register" | "forgot";

const linkBtnStyle: React.CSSProperties = {
  background: "transparent",
  border: "none",
  color: "var(--ft-accent-text)",
  fontSize: "0.8rem",
  cursor: "pointer",
  textAlign: "left",
  padding: 0,
};

const noticeStyle: React.CSSProperties = {
  margin: 0,
  fontSize: "0.8rem",
  color: "var(--ft-text-secondary)",
  lineHeight: 1.45,
};

const errorBoxStyle: React.CSSProperties = {
  fontSize: "0.8rem",
  color: "var(--ft-danger-pale)",
  background: "var(--ft-danger-soft)",
  border: "1px solid var(--ft-danger-border)",
  borderRadius: "8px",
  padding: "10px 12px",
  lineHeight: 1.45,
};

const RESEND_FAIL = "發送失敗，請稍後再試";
const RESEND_RATE = "嘗試次數過多，請稍後再試";

export type LoginPageProps = {
  onAuthenticated: (user: AuthUser) => void;
};

function readRegInviteFromUrl(): string {
  try {
    const q = new URLSearchParams(window.location.search);
    return (q.get("reg_invite") || "").trim();
  } catch {
    return "";
  }
}

function readOidcBannerFromUrl(): {
  kind: "status" | "error";
  text: string;
} | null {
  try {
    const q = new URLSearchParams(window.location.search);
    const err = (q.get("oidc_error") || "").trim();
    const oidc = q.get("oidc");
    if (err || oidc) {
      q.delete("oidc_error");
      q.delete("oidc");
      const nextSearch = q.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
      window.history.replaceState({}, "", nextUrl);
    }
    if (err) {
      return { kind: "error", text: oidcCallbackErrorMessage(err) };
    }
    if (oidc === "link_required") {
      return {
        kind: "status",
        text: "此 Email 已註冊。請在此瀏覽器使用既有登入方式登入，系統將自動完成第三方帳號連結。",
      };
    }
  } catch {
    // ignore URL errors
  }
  return null;
}

export default function LoginPage({ onAuthenticated }: LoginPageProps) {
  const emailId = useId();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");
  const [inviteToken, setInviteToken] = useState(readRegInviteFromUrl);
  const [regConfig, setRegConfig] = useState<RegisterConfig | null>(null);
  const [oidcBanner] = useState(readOidcBannerFromUrl);

  const [forgotSent, setForgotSent] = useState(false);
  const [resendState, setResendState] = useState<
    "idle" | "pending" | "sent" | "failed"
  >("idle");
  const [resendMessage, setResendMessage] = useState(RESEND_FAIL);
  const resendTicket = useRef(0);
  const [error, dispatch, isPending] = useActionState(
    async (_prevError: string | null, intent: "submit" | "reset") => {
      if (intent === "reset") return null;
      try {
        if (mode === "forgot") {
          await forgotPasswordRequest(email);
          setForgotSent(true);
          return null;
        }
        const user =
          mode === "login"
            ? await loginRequest(email, password)
            : await registerRequest(
                email,
                password,
                nickname,
                needInvite || inviteToken.trim()
                  ? inviteToken.trim()
                  : undefined,
              );
        onAuthenticated(user);
        return null;
      } catch (err) {
        if (
          err instanceof Error &&
          err.message.startsWith("REGISTER_SUCCESS:")
        ) {
          const msg = err.message.replace("REGISTER_SUCCESS:", "");
          setMode("login");
          return msg; // Set this message as the "error" state so it displays
        }
        return await authErrorMessage(err, mode);
      }
    },
    null,
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const cfg = await fetchRegisterConfig();
      if (cancelled) return;
      setRegConfig(cfg);
      const fromUrl = readRegInviteFromUrl();
      if (fromUrl && cfg.mode === "invite") {
        setMode("register");
        setInviteToken(fromUrl);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const registerAllowed =
    !regConfig ||
    regConfig.mode === "open" ||
    regConfig.mode === "invite" ||
    regConfig.bootstrap_open;
  const registerClosed = regConfig?.mode === "closed";
  const needInvite = regConfig?.mode === "invite" && !regConfig.bootstrap_open;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (resendState !== "pending") {
      setResendState("idle");
    }
    startTransition(() => {
      dispatch("submit");
    });
  };

  const resetForm = () => {
    setEmail("");
    setNickname("");
    setPassword("");
    setForgotSent(false);
    resendTicket.current += 1;
    setResendState("idle");
    startTransition(() => {
      dispatch("reset");
    });
  };

  const sendVerificationAgain = () => {
    const address = email.trim();
    if (!address || resendState === "pending") return;
    const ticket = resendTicket.current + 1;
    resendTicket.current = ticket;
    setResendState("pending");
    startTransition(() => {
      dispatch("reset");
    });
    void (async () => {
      try {
        await resendVerificationRequest(address);
        if (resendTicket.current !== ticket) return;
        setResendState("sent");
      } catch (err) {
        if (resendTicket.current !== ticket) return;
        setResendMessage(
          err instanceof HTTPError && err.response.status === 429
            ? RESEND_RATE
            : RESEND_FAIL,
        );
        setResendState("failed");
      }
    })();
  };

  const submitLooksBusy =
    isPending || resendState === "pending" || (mode === "forgot" && forgotSent);

  return (
    <main
      className="ft-mobile-scroll"
      style={{
        minHeight: "100%",
        height: "100%",
        overflowY: "auto",
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding:
          "max(24px, env(safe-area-inset-top, 0px)) 24px max(24px, env(safe-area-inset-bottom, 0px))",
        background:
          "radial-gradient(ellipse at top, var(--ft-surface) 0%, var(--ft-surface) 55%, var(--ft-surface-raised) 100%)",
        color: "var(--ft-text-secondary)",
        fontFamily:
          '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", "Segoe UI", sans-serif',
      }}
    >
      <title>
        {mode === "login"
          ? "登入 - Fin Tank"
          : mode === "forgot"
            ? "忘記密碼 - Fin Tank"
            : "註冊 - Fin Tank"}
      </title>
      <form
        onSubmit={handleSubmit}
        data-testid={mode === "forgot" ? "forgot-password-form" : undefined}
        style={{
          width: "100%",
          maxWidth: "380px",
          display: "flex",
          flexDirection: "column",
          gap: "14px",
          padding: "28px 24px",
          borderRadius: "16px",
          border: "1px solid var(--ft-border-subtle)",
          background: "var(--ft-surface)",
        }}
      >
        <div>
          <h1
            style={{
              margin: 0,
              fontSize: "18px",
              fontWeight: 700,
              letterSpacing: "0.04em",
              color: "var(--ft-text)",
            }}
          >
            Fin Tank
          </h1>
          <p
            style={{
              margin: "6px 0 0",
              fontSize: "0.85rem",
              color: "var(--ft-text-muted)",
            }}
          >
            {mode === "forgot"
              ? "輸入 Email，我們會寄出重設連結（若該地址有帳號）"
              : mode === "login"
                ? "登入以同步你的私人帳本"
                : regConfig?.bootstrap_open
                  ? "建立第一個帳號（無需邀請碼）"
                  : needInvite
                    ? "使用邀請碼註冊新帳號"
                    : "註冊新帳號（資料互相隔離）"}
          </p>
        </div>

        {mode === "register" ? (
          <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
            暱稱
            <input
              type="text"
              autoComplete="nickname"
              required
              maxLength={32}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="顯示名稱"
              style={{ ...authFieldStyle, marginTop: 6 }}
            />
          </label>
        ) : null}

        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label
            htmlFor={emailId}
            style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}
          >
            Email
          </label>
          <EmailInput
            id={emailId}
            autoComplete="email"
            required
            value={email}
            onValueChange={setEmail}
            suggestMode={mode === "login" ? "at" : "always"}
            style={authFieldStyle}
          />
        </div>

        {mode !== "forgot" ? (
          <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
            密碼（至少 8 碼）
            <input
              type="password"
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ ...authFieldStyle, marginTop: 6 }}
            />
          </label>
        ) : null}

        {mode === "register" && needInvite ? (
          <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
            註冊邀請碼
            <input
              type="text"
              autoComplete="off"
              required
              value={inviteToken}
              onChange={(e) => setInviteToken(e.target.value)}
              placeholder="貼上邀請碼"
              style={{
                ...authFieldStyle,
                marginTop: 6,
                fontFamily: "monospace",
              }}
            />
          </label>
        ) : null}

        {oidcBanner ? (
          <div
            role={oidcBanner.kind === "error" ? "alert" : "status"}
            data-testid="oidc-login-banner"
            style={
              oidcBanner.kind === "error"
                ? errorBoxStyle
                : {
                    ...noticeStyle,
                    padding: "10px 12px",
                    borderRadius: "var(--ft-radius-md)",
                    border: "1px solid var(--ft-accent-soft)",
                    background: "var(--ft-glass-bg)",
                  }
            }
          >
            {oidcBanner.text}
          </div>
        ) : null}

        {error && (
          <div role="alert" style={errorBoxStyle}>
            {error}
          </div>
        )}

        {forgotSent && mode === "forgot" ? (
          <p role="status" style={noticeStyle}>
            若此 Email 有帳號，我們已寄出重設連結。
          </p>
        ) : null}

        {mode === "register" && registerClosed ? (
          <p
            style={{
              margin: 0,
              fontSize: "0.8rem",
              color: "var(--ft-warning)",
            }}
          >
            目前未開放註冊。
          </p>
        ) : (
          <button
            type="submit"
            disabled={
              isPending ||
              resendState === "pending" ||
              (mode === "register" && !registerAllowed) ||
              (mode === "forgot" && forgotSent)
            }
            style={{
              marginTop: 4,
              minHeight: 44,
              padding: "10px 14px",
              borderRadius: "8px",
              border: "none",
              background: submitLooksBusy
                ? "var(--ft-text-faint)"
                : "var(--ft-accent-strong)",
              color: "var(--ft-on-rail)",
              fontWeight: 600,
              cursor: submitLooksBusy ? "wait" : "pointer",
              boxSizing: "border-box",
            }}
          >
            {isPending
              ? "處理中…"
              : mode === "login"
                ? "登入"
                : mode === "forgot"
                  ? "寄出重設連結"
                  : "註冊"}
          </button>
        )}

        {mode === "login" ? (
          <>
            <OidcLoginButtons
              providers={regConfig?.oidc_providers ?? []}
              inviteToken={inviteToken}
              disabled={isPending || resendState === "pending"}
            />
            <PasskeyLoginButton
              onAuthenticated={onAuthenticated}
              disabled={isPending || resendState === "pending"}
            />
          </>
        ) : null}

        {mode === "login" ? (
          <div style={{ display: "flex", gap: 16 }}>
            <button
              type="button"
              data-testid="toggle-forgot-password"
              disabled={isPending || resendState === "pending"}
              onClick={() => {
                setMode("forgot");
                setForgotSent(false);
                resendTicket.current += 1;
                setResendState("idle");
                startTransition(() => {
                  dispatch("reset");
                });
              }}
              style={linkBtnStyle}
            >
              忘記密碼
            </button>
            <button
              type="button"
              disabled={isPending || resendState === "pending" || !email.trim()}
              onClick={sendVerificationAgain}
              style={linkBtnStyle}
            >
              重發驗證信
            </button>
          </div>
        ) : null}

        {mode === "login" && resendState === "pending" ? (
          <p role="status" style={noticeStyle}>
            正在寄出驗證信…
          </p>
        ) : null}

        {mode === "login" && resendState === "sent" ? (
          <p role="status" style={noticeStyle}>
            若此信箱尚未驗證，我們已寄出驗證信。
          </p>
        ) : null}

        {mode === "login" && resendState === "failed" ? (
          <p role="alert" style={errorBoxStyle}>
            {resendMessage}
          </p>
        ) : null}

        {mode === "forgot" ? (
          <button
            type="button"
            disabled={isPending}
            onClick={() => {
              setMode("login");
              setForgotSent(false);
              startTransition(() => {
                dispatch("reset");
              });
            }}
            style={linkBtnStyle}
          >
            回到登入
          </button>
        ) : null}

        {registerClosed ? (
          mode === "register" ? (
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                setMode("login");
                resetForm();
              }}
              style={linkBtnStyle}
            >
              已有帳號？登入
            </button>
          ) : null
        ) : mode === "forgot" ? null : (
          <button
            type="button"
            disabled={isPending || resendState === "pending"}
            onClick={() => {
              setMode(mode === "register" ? "login" : "register");
              resetForm();
            }}
            style={linkBtnStyle}
          >
            {mode === "register" ? "已有帳號？登入" : "還沒有帳號？註冊"}
          </button>
        )}
      </form>
    </main>
  );
}

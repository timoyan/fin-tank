import { useTranslation } from "react-i18next";
import { errorBoxStyle, linkBtnStyle, noticeStyle } from "./loginStyles";
import type { LoginMode } from "./useLoginForm";

type LoginFooterActionsProps = {
  mode: LoginMode;
  email: string;
  isPending: boolean;
  resendState: "idle" | "pending" | "sent" | "failed";
  resendErrorKind: "fail" | "rate";
  registerClosed: boolean | undefined;
  onOpenForgot: () => void;
  onResendVerification: () => void;
  onBackToLoginFromForgot: () => void;
  onSwitchToLogin: () => void;
  onToggleAuthMode: () => void;
};

export function LoginFooterActions({
  mode,
  email,
  isPending,
  resendState,
  resendErrorKind,
  registerClosed,
  onOpenForgot,
  onResendVerification,
  onBackToLoginFromForgot,
  onSwitchToLogin,
  onToggleAuthMode,
}: LoginFooterActionsProps) {
  const { t } = useTranslation("auth");
  const resendBusy = resendState === "pending";
  const resendMessage =
    resendErrorKind === "rate"
      ? t("login.resendRateLimited")
      : t("login.resendFailed");

  return (
    <>
      {mode === "login" ? (
        <div style={{ display: "flex", gap: 16 }}>
          <button
            type="button"
            data-testid="toggle-forgot-password"
            disabled={isPending || resendBusy}
            onClick={onOpenForgot}
            style={linkBtnStyle}
          >
            {t("login.forgotPassword")}
          </button>
          <button
            type="button"
            disabled={isPending || resendBusy || !email.trim()}
            onClick={onResendVerification}
            style={linkBtnStyle}
          >
            {t("login.resendVerification")}
          </button>
        </div>
      ) : null}

      {mode === "login" && resendState === "pending" ? (
        <p role="status" style={noticeStyle}>
          {t("login.resendPending")}
        </p>
      ) : null}

      {mode === "login" && resendState === "sent" ? (
        <p role="status" style={noticeStyle}>
          {t("login.resendSent")}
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
          onClick={onBackToLoginFromForgot}
          style={linkBtnStyle}
        >
          {t("login.backToLogin")}
        </button>
      ) : null}

      {registerClosed ? (
        mode === "register" ? (
          <button
            type="button"
            disabled={isPending}
            onClick={onSwitchToLogin}
            style={linkBtnStyle}
          >
            {t("login.haveAccount")}
          </button>
        ) : null
      ) : mode === "forgot" ? null : (
        <button
          type="button"
          disabled={isPending || resendBusy}
          onClick={onToggleAuthMode}
          style={linkBtnStyle}
        >
          {mode === "register" ? t("login.haveAccount") : t("login.noAccount")}
        </button>
      )}
    </>
  );
}

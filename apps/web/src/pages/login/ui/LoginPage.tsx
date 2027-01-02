import { useId } from "react";
import { useTranslation } from "react-i18next";
import { OidcLoginButtons } from "@/features/manage-oidc";
import { PasskeyLoginButton } from "@/features/manage-passkeys";
import type { AuthUser } from "@/shared/auth/authApi";
import { LanguageSwitcher } from "@/shared/ui/LanguageSwitcher";
import { LoginFooterActions } from "./LoginFooterActions";
import { LoginFormFields } from "./LoginFormFields";
import { errorBoxStyle, noticeStyle } from "./loginStyles";
import { useLoginForm } from "./useLoginForm";

export type LoginPageProps = {
  onAuthenticated: (user: AuthUser) => void;
};

export default function LoginPage({ onAuthenticated }: LoginPageProps) {
  const { t } = useTranslation("auth");
  const emailId = useId();
  const form = useLoginForm(onAuthenticated);
  const {
    mode,
    fields,
    regConfig,
    oidcBanner,
    forgotSent,
    resendState,
    resendErrorKind,
    error,
    isPending,
    registerAllowed,
    registerClosed,
    needInvite,
  } = form;

  const submitLooksBusy =
    isPending || resendState === "pending" || (mode === "forgot" && forgotSent);

  const pageTitle =
    mode === "login"
      ? t("login.titleLogin")
      : mode === "forgot"
        ? t("login.titleForgot")
        : t("login.titleRegister");

  const subtitle =
    mode === "forgot"
      ? t("login.subtitleForgot")
      : mode === "login"
        ? t("login.subtitleLogin")
        : regConfig?.bootstrap_open
          ? t("login.subtitleBootstrap")
          : needInvite
            ? t("login.subtitleInvite")
            : t("login.subtitleRegister");

  const submitLabel = isPending
    ? t("login.submitPending")
    : mode === "login"
      ? t("login.submitLogin")
      : mode === "forgot"
        ? t("login.submitForgot")
        : t("login.submitRegister");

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
          '"PingFang TC", "Microsoft JhengHei", "Noto Sans TC", "Segoe UI", sans-serif',
      }}
    >
      <title>{pageTitle}</title>
      <form
        onSubmit={form.handleSubmit}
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
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            }}
          >
            <h1
              style={{
                margin: 0,
                fontSize: "18px",
                fontWeight: 700,
                letterSpacing: "0.04em",
                color: "var(--ft-text)",
              }}
            >
              {t("brand", { ns: "common" })}
            </h1>
            <LanguageSwitcher variant="compact" />
          </div>
          <p
            style={{
              margin: "6px 0 0",
              fontSize: "0.85rem",
              color: "var(--ft-text-muted)",
            }}
          >
            {subtitle}
          </p>
        </div>

        <LoginFormFields
          mode={mode}
          emailId={emailId}
          fields={fields}
          needInvite={needInvite}
          onChange={form.updateField}
        />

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
            {oidcBanner.kind === "error"
              ? oidcBanner.text
              : t(oidcBanner.i18nKey)}
          </div>
        ) : null}

        {error && (
          <div role="alert" style={errorBoxStyle}>
            {error}
          </div>
        )}

        {forgotSent && mode === "forgot" ? (
          <p role="status" style={noticeStyle}>
            {t("login.forgotSent")}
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
            {t("login.registerClosed")}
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
            {submitLabel}
          </button>
        )}

        {mode === "login" ? (
          <>
            <OidcLoginButtons
              providers={regConfig?.oidc_providers ?? []}
              inviteToken={fields.inviteToken}
              disabled={isPending || resendState === "pending"}
            />
            <PasskeyLoginButton
              onAuthenticated={onAuthenticated}
              disabled={isPending || resendState === "pending"}
            />
          </>
        ) : null}

        <LoginFooterActions
          mode={mode}
          email={fields.email}
          isPending={isPending}
          resendState={resendState}
          resendErrorKind={resendErrorKind}
          registerClosed={registerClosed}
          onOpenForgot={form.openForgotMode}
          onResendVerification={form.sendVerificationAgain}
          onBackToLoginFromForgot={form.backToLoginFromForgot}
          onSwitchToLogin={form.switchToLogin}
          onToggleAuthMode={form.toggleAuthMode}
        />
      </form>
    </main>
  );
}

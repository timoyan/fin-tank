import { lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { useEmailChangeConfirmOnLoad } from "@/app/useEmailChangeConfirmOnLoad";
import { useOAuthAuthorizeReturn } from "@/app/useOAuthAuthorizeReturn";
import { useSessionBootstrap } from "@/app/useSessionBootstrap";
import { purgeLegacyLocalState } from "@/shared/auth/purgeLegacyLocalState";

const LoginPage = lazy(() => import("@/pages/login"));
const ResetPasswordPage = lazy(() => import("@/pages/reset-password"));
const VerifyEmailPage = lazy(
  () => import("@/pages/verify-email/ui/VerifyEmailPage"),
);
const AuthenticatedApp = lazy(() => import("@/app/AuthenticatedApp"));

purgeLegacyLocalState();

function LoadingFallback() {
  const { t } = useTranslation("common");
  return (
    <div
      style={{
        minHeight: "100%",
        height: "100%",
        overflowY: "auto",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--ft-surface)",
        color: "var(--ft-text-muted)",
      }}
    >
      {t("loading")}
    </div>
  );
}

function FloatingBanner({
  kind,
  testId,
  text,
  onDismiss,
}: {
  kind: "error" | "info";
  testId: string;
  text: string;
  onDismiss: () => void;
}) {
  const { t } = useTranslation("common");
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      data-testid={testId}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "10px",
        padding: "6px 8px 6px 14px",
        borderRadius: "var(--ft-radius-md)",
        border:
          kind === "error"
            ? "1px solid var(--ft-danger-border)"
            : "1px solid var(--ft-accent-soft)",
        background:
          kind === "error"
            ? "var(--ft-danger-soft)"
            : "var(--ft-surface-elevated)",
        color: kind === "error" ? "var(--ft-danger-pale)" : "var(--ft-text)",
        fontSize: "0.85rem",
        maxWidth: "calc(100vw - 24px)",
      }}
    >
      <span>{text}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t("dismissNotice")}
        style={{
          background: "transparent",
          border: "none",
          color: "inherit",
          cursor: "pointer",
          fontSize: "0.95rem",
          minWidth: 40,
          minHeight: 40,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        ✕
      </button>
    </div>
  );
}

export default function App() {
  const { t } = useTranslation("common");
  const location = useLocation();
  const {
    user,
    authReady,
    bootError,
    sessionNotice,
    dismissSessionNotice,
    onAuthenticated,
    refreshUser,
    logout,
  } = useSessionBootstrap();
  const { emailChangeBanner, dismissEmailChangeBanner } =
    useEmailChangeConfirmOnLoad(() => {
      void refreshUser();
    });
  const { handleAuthenticated } = useOAuthAuthorizeReturn({
    user,
    authReady,
    onAuthenticated,
  });

  const showSessionBanner = Boolean(!user && sessionNotice);
  const bannerNode =
    emailChangeBanner || showSessionBanner ? (
      <div
        style={{
          position: "fixed",
          top: "max(12px, env(safe-area-inset-top))",
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 1200,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "8px",
          maxWidth: "calc(100vw - 24px)",
        }}
      >
        {emailChangeBanner && (
          <FloatingBanner
            kind={emailChangeBanner.kind === "error" ? "error" : "info"}
            testId="email-change-banner"
            text={emailChangeBanner.text}
            onDismiss={dismissEmailChangeBanner}
          />
        )}
        {!user && sessionNotice && (
          <FloatingBanner
            kind="error"
            testId="session-expired-banner"
            text={sessionNotice}
            onDismiss={dismissSessionNotice}
          />
        )}
      </div>
    ) : null;

  const publicPath = location.pathname.replace(/\/+$/, "") || "/";
  if (publicPath === "/reset-password") {
    return (
      <Suspense
        fallback={
          <div
            style={{
              minHeight: "100%",
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "var(--ft-surface)",
              color: "var(--ft-text-muted)",
            }}
          >
            {t("loading")}
          </div>
        }
      >
        <ResetPasswordPage />
      </Suspense>
    );
  }

  if (publicPath === "/verify-email") {
    return (
      <Suspense
        fallback={
          <div
            style={{
              minHeight: "100%",
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "var(--ft-surface)",
              color: "var(--ft-text-muted)",
            }}
          >
            {t("loading")}
          </div>
        }
      >
        <VerifyEmailPage />
      </Suspense>
    );
  }

  if (!authReady) {
    return <LoadingFallback />;
  }

  if (!user) {
    return (
      <>
        {bannerNode}
        {bootError && (
          <div
            style={{
              position: "fixed",
              top: 8,
              left: 8,
              right: 8,
              fontSize: "0.75rem",
              color: "var(--ft-danger-pale)",
              textAlign: "center",
            }}
          >
            {bootError}
          </div>
        )}
        <Suspense
          fallback={
            <div
              style={{
                minHeight: "100%",
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "var(--ft-surface)",
                color: "var(--ft-text-muted)",
              }}
            >
              {t("loading")}
            </div>
          }
        >
          <LoginPage onAuthenticated={handleAuthenticated} />
        </Suspense>
      </>
    );
  }

  return (
    <>
      {bannerNode}
      <Suspense fallback={<LoadingFallback />}>
        <AuthenticatedApp user={user} onLogout={logout} />
      </Suspense>
    </>
  );
}

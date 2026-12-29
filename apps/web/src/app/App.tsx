import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useClientSyncRhythm } from "@/app/useClientSyncRhythm";
import { useEmailChangeConfirmOnLoad } from "@/app/useEmailChangeConfirmOnLoad";
import { useInviteAcceptOnLoad } from "@/app/useInviteAcceptOnLoad";
import { useOAuthAuthorizeReturn } from "@/app/useOAuthAuthorizeReturn";
import { useSessionBootstrap } from "@/app/useSessionBootstrap";
import { useUrlPageUiSync } from "@/app/useUrlPageUiSync";
import { WorkspaceDocumentTitle } from "@/app/WorkspaceDocumentTitle";
import type { AuthUser } from "@/shared/auth/authApi";
import { purgeLegacyLocalState } from "@/shared/auth/purgeLegacyLocalState";
import {
  mapLocationForViewport,
  normalizeSearchForPath,
} from "@/shared/lib/urlPageUi";
import { useEnsurePersonalCategoryCatalog } from "@/shared/lib/useEnsurePersonalCategoryCatalog";
import { useEnsurePersonalFundingCatalog } from "@/shared/lib/useEnsurePersonalFundingCatalog";
import { useFinanceQueryPersist } from "@/shared/lib/useFinanceQueryPersist";
import { type AppContextProps, AppProvider } from "@/shared/model/appContext";

const AuthenticatedShell = lazy(() => import("@/widgets/authenticated-shell"));
const MobileLayout = lazy(() => import("@/widgets/mobile-shell"));

const DashboardPage = lazy(() => import("@/pages/dashboard"));
const LoginPage = lazy(() => import("@/pages/login"));
const PersonalPage = lazy(() => import("@/pages/personal"));
const RetirementPage = lazy(() => import("@/pages/retirement"));
const SchedulePage = lazy(() => import("@/pages/schedule"));
const SharePage = lazy(() => import("@/pages/share"));
const MorePage = lazy(() => import("@/pages/more"));
const SettingsPage = lazy(() => import("@/pages/settings"));
const ResetPasswordPage = lazy(() => import("@/pages/reset-password"));
const VerifyEmailPage = lazy(
  () => import("@/pages/verify-email/ui/VerifyEmailPage"),
);
const AuthorizeConsentPage = lazy(() =>
  import("@/pages/oauth").then((m) => ({ default: m.AuthorizeConsentPage })),
);

purgeLegacyLocalState();

function MappedRedirect({
  isMobile,
  pathname,
}: {
  isMobile: boolean;
  pathname: string;
}) {
  const { search } = useLocation();
  const mapped = mapLocationForViewport(isMobile, pathname, search);
  return (
    <Navigate
      to={{ pathname: mapped.pathname, search: mapped.search }}
      replace
    />
  );
}

/** 窄螢幕沒有 /settings。第一個 render 就導到更多，避免 splat 先吃掉。 */
function MobileSettingsRedirect() {
  return <MappedRedirect isMobile pathname="/settings" />;
}

/** 寬螢幕沒有 /more。第一個 render 就映回桌機 path，避免 splat 先送回總覽。 */
function DesktopMoreRedirect() {
  return <MappedRedirect isMobile={false} pathname="/more" />;
}

function OAuthAuthorizeRoute() {
  const { t } = useTranslation("common");
  return (
    <Suspense
      fallback={
        <div
          style={{
            minHeight: "100%",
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
      <AuthorizeConsentPage />
    </Suspense>
  );
}

function ShellFallback() {
  const { t } = useTranslation("common");
  return (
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
  );
}

function getInitialIsMobile(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia === "function") {
    return window.matchMedia("(max-width: 767px)").matches;
  }
  return window.innerWidth < 768;
}

function getInitialIsTouch(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia === "function") {
    return window.matchMedia("(pointer: coarse)").matches;
  }
  return false;
}

function AuthenticatedApp({
  user,
  onLogout,
}: {
  user: AuthUser;
  onLogout: () => Promise<void>;
}) {
  const location = useLocation();
  const dashboardSearch = normalizeSearchForPath("/dashboard", location.search);

  const [isMobile, setIsMobile] = useState<boolean>(getInitialIsMobile);
  useUrlPageUiSync(isMobile);

  const [isTouch, setIsTouch] = useState<boolean>(getInitialIsTouch);

  const { isOnline, wsLive, syncStatus, triggerSync } =
    useClientSyncRhythm(user);
  useFinanceQueryPersist(user.id);
  useInviteAcceptOnLoad(triggerSync);
  useEnsurePersonalCategoryCatalog(true);
  useEnsurePersonalFundingCatalog(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (typeof window.matchMedia !== "function") {
      setIsMobile(window.innerWidth < 768);
      return;
    }

    const mobileMedia = window.matchMedia("(max-width: 767px)");
    const touchMedia = window.matchMedia("(pointer: coarse)");
    setIsMobile(mobileMedia.matches);
    setIsTouch(touchMedia.matches);

    const handleMobileChange = (e: MediaQueryListEvent) => {
      setIsMobile(e.matches);
    };
    const handleTouchChange = (e: MediaQueryListEvent) => {
      setIsTouch(e.matches);
    };

    mobileMedia.addEventListener("change", handleMobileChange);
    touchMedia.addEventListener("change", handleTouchChange);

    return () => {
      mobileMedia.removeEventListener("change", handleMobileChange);
      touchMedia.removeEventListener("change", handleTouchChange);
    };
  }, []);

  const contextValue = useMemo<AppContextProps>(
    () => ({
      isTouch,
      isMobile,
      isOnline,
      wsLive,
      syncStatus,
      triggerSync,
      user,
      logout: onLogout,
    }),
    [
      isTouch,
      isMobile,
      isOnline,
      wsLive,
      syncStatus,
      triggerSync,
      user,
      onLogout,
    ],
  );

  return (
    <AppProvider value={contextValue}>
      <WorkspaceDocumentTitle />
      <div className="app-container" style={{ height: "100%" }}>
        <Suspense fallback={<ShellFallback />}>
          <Routes>
            <Route path="/oauth/authorize" element={<OAuthAuthorizeRoute />} />
            {isMobile ? (
              <Route element={<MobileLayout />}>
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="personal" element={<PersonalPage />} />
                <Route path="share" element={<SharePage />} />
                <Route path="more" element={<MorePage />} />
                <Route
                  path="schedule"
                  element={<Navigate to="/more?tab=schedule" replace />}
                />
                <Route
                  path="retirement"
                  element={<Navigate to="/more?tab=retirement" replace />}
                />
                <Route path="settings" element={<MobileSettingsRedirect />} />
                <Route
                  path="/"
                  element={
                    <Navigate
                      to={{ pathname: "/dashboard", search: dashboardSearch }}
                      replace
                    />
                  }
                />
                <Route
                  path="*"
                  element={
                    <Navigate
                      to={{ pathname: "/dashboard", search: dashboardSearch }}
                      replace
                    />
                  }
                />
              </Route>
            ) : (
              <Route element={<AuthenticatedShell />}>
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="personal" element={<PersonalPage />} />
                <Route path="share" element={<SharePage />} />
                <Route path="schedule" element={<SchedulePage />} />
                <Route path="retirement" element={<RetirementPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="more" element={<DesktopMoreRedirect />} />
                <Route
                  path="/"
                  element={
                    <Navigate
                      to={{ pathname: "/dashboard", search: dashboardSearch }}
                      replace
                    />
                  }
                />
                <Route
                  path="*"
                  element={
                    <Navigate
                      to={{ pathname: "/dashboard", search: dashboardSearch }}
                      replace
                    />
                  }
                />
              </Route>
            )}
          </Routes>
        </Suspense>
      </div>
    </AppProvider>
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
      <AuthenticatedApp user={user} onLogout={logout} />
    </>
  );
}

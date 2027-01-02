import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useClientSyncRhythm } from "@/app/useClientSyncRhythm";
import { useInviteAcceptOnLoad } from "@/app/useInviteAcceptOnLoad";
import { useUrlPageUiSync } from "@/app/useUrlPageUiSync";
import { WorkspaceDocumentTitle } from "@/app/WorkspaceDocumentTitle";
import type { AuthUser } from "@/shared/auth/authApi";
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
const PersonalPage = lazy(() => import("@/pages/personal"));
const RetirementPage = lazy(() => import("@/pages/retirement"));
const SchedulePage = lazy(() => import("@/pages/schedule"));
const SharePage = lazy(() => import("@/pages/share"));
const MorePage = lazy(() => import("@/pages/more"));
const SettingsPage = lazy(() => import("@/pages/settings"));
const AuthorizeConsentPage = lazy(() =>
  import("@/pages/oauth").then((m) => ({ default: m.AuthorizeConsentPage })),
);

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

export default function AuthenticatedApp({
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

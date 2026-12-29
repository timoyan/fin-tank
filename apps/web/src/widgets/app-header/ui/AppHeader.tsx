import {
  ArrowLeftRight,
  BookOpen,
  CalendarClock,
  Landmark,
  Languages,
  LayoutDashboard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Settings,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type React from "react";
import { lazy, Suspense, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, useLocation } from "react-router-dom";
import {
  formatDateTime,
  getActiveLocale,
  LOCALE_LABELS,
  SUPPORTED_LOCALES,
  setLocale,
} from "@/shared/i18n";
import { getCommandShortcutLabel } from "@/shared/lib/commandShortcut";
import { usePwaUpdate } from "@/shared/lib/pwa/pwaUpdate";
import { useUiDrawer } from "@/shared/lib/uiQuery";
import { useApp } from "@/shared/model/appContext";
import { useFinanceStore } from "@/shared/model/finance/store";
import {
  formatSyncStatusLabel,
  formatSyncStatusTitle,
} from "@/shared/sync/syncStatusLabel";
import { useCollapsibleRail } from "@/widgets/app-header/model/useCollapsibleRail";

const ExchangeRateDrawer = lazy(
  () => import("@/features/manage-exchange-rates"),
);

function AppHeaderExchangeRateDrawer({ onClose }: { onClose: () => void }) {
  const rates = useFinanceStore((s) => s.rates);
  return <ExchangeRateDrawer isOpen onClose={onClose} rates={rates} />;
}

const preloadExchangeRateDrawer = () => {
  void import("@/features/manage-exchange-rates");
};

const ICON_PROPS = {
  size: 18,
  "aria-hidden": true as const,
  style: { flexShrink: 0 },
};

const TOP_TABS = [
  { to: "/dashboard", labelKey: "nav.dashboard", Icon: LayoutDashboard },
  { to: "/personal", labelKey: "nav.personal", Icon: Wallet },
] as const;

const SHARE_CHILDREN = [
  {
    to: "/share",
    labelKey: "nav.shareLedgers",
    kind: "ledgers",
    Icon: BookOpen,
  },
  {
    to: "/share?shareTab=portfolio",
    labelKey: "nav.sharePortfolio",
    kind: "portfolio",
    Icon: TrendingUp,
  },
] as const;

const BOTTOM_TABS = [
  { to: "/schedule", labelKey: "nav.schedule", Icon: CalendarClock },
  { to: "/retirement", labelKey: "nav.retirement", Icon: Landmark },
] as const;

/** Align with useShareSelection：book／newBook 暗示投資簿 */
function shareChildActive(
  pathname: string,
  search: string,
): "ledgers" | "portfolio" | null {
  if (pathname !== "/share") return null;
  const q = new URLSearchParams(search);
  if (
    q.get("shareTab") === "portfolio" ||
    q.get("book") ||
    q.get("newBook") === "1"
  ) {
    return "portfolio";
  }
  return "ledgers";
}

/** Desktop rail: brand, workspace nav, tools parked at the foot. */
export default function AppHeader({
  onOpenCommandPalette,
}: {
  onOpenCommandPalette?: () => void;
}) {
  const { t, i18n } = useTranslation("shell");
  const { user, logout, syncStatus, wsLive, triggerSync } = useApp();
  const { collapsed, toggle } = useCollapsibleRail();
  const shortcutLabel = useMemo(() => getCommandShortcutLabel(), []);
  const { needRefresh, updateServiceWorker } = usePwaUpdate();
  const lastSyncTime = useFinanceStore((s) => s.last_sync_time);
  const { drawer, openDrawer, closeDrawer } = useUiDrawer();
  const isRatesOpen = drawer === "rates";
  const { pathname, search } = useLocation();
  const activeShare = shareChildActive(pathname, search);

  const lastSyncLabel = useMemo(() => {
    if (!lastSyncTime) return "";
    // Depend on active language so formatted sync time updates immediately
    void i18n.language;
    return formatDateTime(lastSyncTime, {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }, [lastSyncTime, i18n.language]);

  const settledStatusRef = useRef<"synced" | "offline">(
    syncStatus === "offline" ? "offline" : "synced",
  );
  if (syncStatus === "synced" || syncStatus === "offline") {
    settledStatusRef.current = syncStatus;
  }
  const labelStatus = settledStatusRef.current;
  const isSyncing = syncStatus === "syncing";

  const syncLabel = formatSyncStatusLabel({
    offline: labelStatus === "offline",
    wsLive: labelStatus !== "offline" && wsLive,
    lastSyncLabel,
  });

  const syncDotColor =
    labelStatus === "offline" ? "var(--ft-danger)" : "var(--ft-success)";

  const trimmedNickname = (user.nickname ?? "").trim();
  const trimmedEmail = (user.email ?? "").trim();
  const userInitial = (
    Array.from(trimmedNickname || trimmedEmail || "?")[0] ?? "?"
  ).toUpperCase();
  const userTitle =
    trimmedNickname && trimmedEmail
      ? `${trimmedNickname} (${trimmedEmail})`
      : trimmedNickname || trimmedEmail;

  const railStyle: React.CSSProperties = {
    display: "flex",
    flexDirection: "column",
    width: collapsed ? 64 : 220,
    flexShrink: 0,
    height: "100%",
    boxSizing: "border-box",
    padding: collapsed ? "18px 10px 16px" : "18px 12px 16px",
    background: "var(--ft-rail)",
    color: "var(--ft-on-rail)",
    overflowY: "auto",
  };

  const navItem = (isActive: boolean, nested = false): React.CSSProperties => ({
    display: "flex",
    alignItems: "center",
    justifyContent: collapsed ? "center" : "flex-start",
    gap: collapsed ? 0 : 10,
    minHeight: collapsed || !nested ? 44 : 40,
    padding: collapsed ? "8px 0" : nested ? "6px 12px 6px 28px" : "8px 12px",
    borderRadius: 6,
    fontSize: nested ? 15 : 16,
    fontWeight: nested ? 500 : 600,
    textDecoration: "none",
    color: isActive ? "var(--ft-text)" : "var(--ft-on-rail)",
    background: isActive ? "var(--ft-on-rail)" : "transparent",
  });

  const footBtn: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    justifyContent: collapsed ? "center" : "flex-start",
    gap: collapsed ? 0 : 8,
    width: "100%",
    minHeight: 44,
    padding: collapsed ? "8px 0" : "8px 12px",
    borderRadius: 6,
    border: "1px solid color-mix(in srgb, var(--ft-on-rail) 28%, transparent)",
    background: "transparent",
    color: "var(--ft-on-rail)",
    fontSize: 14,
    fontWeight: 600,
    textAlign: collapsed ? "center" : "left",
    cursor: "pointer",
    boxSizing: "border-box",
  };

  const toggleLabel = collapsed ? t("rail.expand") : t("rail.collapse");
  // Depend on i18n.language so active/next locale labels update reactively
  void i18n.language;
  const activeLocale = getActiveLocale();
  const nextLocale =
    SUPPORTED_LOCALES[
      (SUPPORTED_LOCALES.indexOf(activeLocale) + 1) % SUPPORTED_LOCALES.length
    ];
  const switchLanguageLabel = t("rail.switchLanguage", {
    next: LOCALE_LABELS[nextLocale],
  });

  return (
    <>
      <header
        className="ft-rail"
        data-collapsed={collapsed ? "true" : "false"}
        style={railStyle}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: collapsed ? "center" : "stretch",
            gap: 8,
            padding: collapsed ? "0 0 12px" : "0 4px 16px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: collapsed ? "center" : "space-between",
              gap: 8,
            }}
          >
            {collapsed ? null : (
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 18,
                  color: "var(--ft-on-rail)",
                  paddingLeft: 4,
                  whiteSpace: "nowrap",
                }}
              >
                {t("brand", { ns: "common" })}
              </div>
            )}
            <button
              type="button"
              onClick={toggle}
              aria-expanded={!collapsed}
              aria-label={toggleLabel}
              title={toggleLabel}
              style={{
                width: collapsed ? "100%" : undefined,
                minWidth: 44,
                minHeight: 44,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                background: "transparent",
                border: "none",
                color: "var(--ft-on-rail)",
                borderRadius: 6,
                cursor: "pointer",
                padding: 0,
              }}
            >
              {collapsed ? (
                <PanelLeftOpen {...ICON_PROPS} />
              ) : (
                <PanelLeftClose {...ICON_PROPS} />
              )}
            </button>
          </div>
          {needRefresh ? (
            <button
              type="button"
              className="action-btn"
              onClick={() => void updateServiceWorker(true)}
              aria-label={t("pwa.update")}
              title={t("pwa.updateTitle")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: collapsed ? 0 : 6,
                width: collapsed ? "100%" : undefined,
                alignSelf: collapsed ? "stretch" : "flex-start",
                background: "var(--ft-on-rail)",
                border: "1px solid var(--ft-on-rail)",
                borderRadius: 6,
                color: "var(--ft-text)",
                cursor: "pointer",
                fontSize: 13,
                fontWeight: 600,
                padding: collapsed ? "6px 0" : "6px 10px",
                minHeight: 44,
                boxSizing: "border-box",
              }}
            >
              <RefreshCw
                size={16}
                aria-hidden={true}
                style={{ flexShrink: 0 }}
              />
              {collapsed ? null : (
                <span style={{ whiteSpace: "nowrap" }}>{t("pwa.update")}</span>
              )}
            </button>
          ) : null}
        </div>
        {onOpenCommandPalette ? (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label={collapsed ? t("rail.quickSearch") : undefined}
            title={
              collapsed
                ? t("rail.quickSearchWithShortcut", { shortcut: shortcutLabel })
                : undefined
            }
            style={{
              ...footBtn,
              justifyContent: collapsed ? "center" : "space-between",
              gap: collapsed ? 0 : 8,
              marginBottom: 8,
            }}
          >
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                minWidth: 0,
              }}
            >
              <Search {...ICON_PROPS} />
              {collapsed ? null : (
                <span style={{ whiteSpace: "nowrap" }}>
                  {t("rail.quickSearch")}
                </span>
              )}
            </span>
            {collapsed ? null : (
              <kbd
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  padding: "2px 6px",
                  borderRadius: "var(--ft-radius-sm)",
                  border:
                    "1px solid color-mix(in srgb, var(--ft-on-rail) 28%, transparent)",
                  color: "var(--ft-on-rail)",
                  lineHeight: 1.2,
                  whiteSpace: "nowrap",
                }}
              >
                {shortcutLabel}
              </kbd>
            )}
          </button>
        ) : null}
        <NavLink
          to="/settings"
          aria-label={collapsed ? t("nav.settings") : undefined}
          title={collapsed ? t("nav.settings") : undefined}
          style={({ isActive }) => ({
            ...footBtn,
            marginBottom: 16,
            textDecoration: "none",
            background: isActive ? "var(--ft-on-rail)" : "transparent",
            color: isActive ? "var(--ft-text)" : "var(--ft-on-rail)",
            borderColor: isActive
              ? "var(--ft-on-rail)"
              : "color-mix(in srgb, var(--ft-on-rail) 28%, transparent)",
          })}
        >
          <Settings {...ICON_PROPS} />
          {collapsed ? null : (
            <span style={{ whiteSpace: "nowrap" }}>{t("nav.settings")}</span>
          )}
        </NavLink>
        <nav
          aria-label={t("nav.workspace")}
          style={{ display: "flex", flexDirection: "column", gap: 4 }}
        >
          {TOP_TABS.map(({ to, labelKey, Icon }) => {
            const label = t(labelKey);
            return (
              <NavLink
                key={to}
                to={to}
                aria-label={collapsed ? label : undefined}
                title={collapsed ? label : undefined}
                style={({ isActive }) => navItem(isActive)}
              >
                <Icon {...ICON_PROPS} />
                {collapsed ? null : (
                  <span style={{ whiteSpace: "nowrap" }}>{label}</span>
                )}
              </NavLink>
            );
          })}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 2,
              marginTop: 2,
            }}
          >
            {collapsed ? (
              <div
                aria-hidden="true"
                style={{
                  height: 1,
                  margin: "6px 4px",
                  background:
                    "color-mix(in srgb, var(--ft-on-rail) 22%, transparent)",
                }}
              />
            ) : (
              <div
                style={{
                  padding: "8px 12px 2px",
                  fontSize: 13,
                  fontWeight: 600,
                  letterSpacing: "0.02em",
                  color:
                    "color-mix(in srgb, var(--ft-on-rail) 72%, transparent)",
                  whiteSpace: "nowrap",
                }}
              >
                {t("nav.share")}
              </div>
            )}
            {SHARE_CHILDREN.map(({ to, labelKey, kind, Icon }) => {
              const label = t(labelKey);
              return (
                <Link
                  key={kind}
                  to={to}
                  aria-label={collapsed ? label : undefined}
                  title={
                    collapsed ? t("rail.shareChildTitle", { label }) : undefined
                  }
                  style={navItem(activeShare === kind, true)}
                  aria-current={activeShare === kind ? "page" : undefined}
                >
                  <Icon {...ICON_PROPS} />
                  {collapsed ? null : (
                    <span style={{ whiteSpace: "nowrap" }}>{label}</span>
                  )}
                </Link>
              );
            })}
          </div>
          {BOTTOM_TABS.map(({ to, labelKey, Icon }) => {
            const label = t(labelKey);
            return (
              <NavLink
                key={to}
                to={to}
                aria-label={collapsed ? label : undefined}
                title={collapsed ? label : undefined}
                style={({ isActive }) => navItem(isActive)}
              >
                <Icon {...ICON_PROPS} />
                {collapsed ? null : (
                  <span style={{ whiteSpace: "nowrap" }}>{label}</span>
                )}
              </NavLink>
            );
          })}
        </nav>
        <div
          style={{
            marginTop: "auto",
            display: "flex",
            flexDirection: "column",
            gap: 8,
            paddingTop: 20,
          }}
        >
          <button
            type="button"
            data-testid="rail-language-toggle"
            onClick={() => {
              void setLocale(nextLocale);
            }}
            aria-label={switchLanguageLabel}
            title={switchLanguageLabel}
            style={footBtn}
          >
            <Languages {...ICON_PROPS} />
            {collapsed ? null : (
              <span style={{ whiteSpace: "nowrap" }}>
                {LOCALE_LABELS[activeLocale]}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => openDrawer("rates")}
            onPointerEnter={preloadExchangeRateDrawer}
            onFocus={preloadExchangeRateDrawer}
            aria-label={collapsed ? t("nav.rates") : undefined}
            title={collapsed ? t("nav.rates") : undefined}
            style={footBtn}
          >
            <ArrowLeftRight {...ICON_PROPS} />
            {collapsed ? null : (
              <span style={{ whiteSpace: "nowrap" }}>{t("nav.rates")}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => triggerSync("all")}
            disabled={isSyncing}
            aria-busy={isSyncing}
            aria-label={
              collapsed
                ? isSyncing
                  ? t("sync.syncing")
                  : syncLabel
                : undefined
            }
            title={formatSyncStatusTitle({
              syncing: isSyncing,
              offline: labelStatus === "offline",
              wsLive: labelStatus !== "offline" && wsLive,
              lastSyncTime,
            })}
            style={{
              ...footBtn,
              cursor: isSyncing ? "default" : "pointer",
            }}
          >
            <span
              aria-hidden
              style={{
                width: 14,
                height: 14,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              {isSyncing ? (
                <svg
                  className="ft-spin"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden={true}
                >
                  <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                  <polyline points="21 3 21 9 15 9" />
                </svg>
              ) : (
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    backgroundColor: syncDotColor,
                  }}
                />
              )}
            </span>
            {collapsed ? null : (
              <span
                style={{
                  minWidth: 0,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {isSyncing ? t("sync.syncing") : syncLabel}
              </span>
            )}
          </button>
          {collapsed ? (
            <div
              role="img"
              aria-label={userTitle}
              title={userTitle}
              style={{
                width: 36,
                height: 36,
                borderRadius: "50%",
                background:
                  "color-mix(in srgb, var(--ft-on-rail) 16%, transparent)",
                color: "var(--ft-on-rail)",
                fontSize: 14,
                fontWeight: 700,
                margin: "4px auto",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                userSelect: "none",
              }}
            >
              {userInitial}
            </div>
          ) : (
            <div style={{ padding: "4px 12px", minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 600,
                  fontSize: 14,
                  color: "var(--ft-on-rail)",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
                title={user.nickname}
              >
                {user.nickname}
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--ft-on-rail)",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
                title={user.email}
              >
                {user.email}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              void logout();
            }}
            aria-label={collapsed ? t("rail.logout") : undefined}
            title={collapsed ? t("rail.logout") : undefined}
            style={footBtn}
          >
            <LogOut {...ICON_PROPS} />
            {collapsed ? null : (
              <span style={{ whiteSpace: "nowrap" }}>{t("rail.logout")}</span>
            )}
          </button>
        </div>
      </header>
      {isRatesOpen ? (
        <Suspense fallback={null}>
          <AppHeaderExchangeRateDrawer onClose={closeDrawer} />
        </Suspense>
      ) : null}
    </>
  );
}

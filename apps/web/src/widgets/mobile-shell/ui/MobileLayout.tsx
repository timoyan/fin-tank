import type React from "react";
import { useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet } from "react-router-dom";
import { formatDateTime } from "@/shared/i18n";
import { usePwaUpdate } from "@/shared/lib/pwa/pwaUpdate";
import { useApp } from "@/shared/model/appContext";
import { useFinanceStore } from "@/shared/model/finance/store";
import {
  formatSyncStatusLabel,
  formatSyncStatusTitle,
} from "@/shared/sync/syncStatusLabel";
import { SkipToMain } from "@/shared/ui/SkipToMain";
import { AiChatDock } from "@/widgets/ai-chat";

const TABS = [
  { to: "/dashboard", labelKey: "nav.dashboard", end: true },
  { to: "/personal", labelKey: "nav.personal", end: false },
  { to: "/share", labelKey: "nav.share", end: false },
  { to: "/more", labelKey: "nav.more", end: false },
] as const;

/** 手機殼：頂欄同步 + Outlet + 底部分頁 */
export default function MobileLayout() {
  const { t, i18n } = useTranslation("shell");
  const { syncStatus, wsLive, triggerSync } = useApp();
  const { needRefresh, updateServiceWorker } = usePwaUpdate();
  const lastSyncTime = useFinanceStore((s) => s.last_sync_time);

  const lastSyncLabel = useMemo(() => {
    if (!lastSyncTime) return "";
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

  const shellStyle: React.CSSProperties = {
    display: "flex",
    flexDirection: "column",
    height: "100%",
    overflow: "hidden",
    position: "relative",
  };

  const barStyle: React.CSSProperties = {
    display: "flex",
    flexDirection: "column",
    gap: 0,
    padding: "8px 12px",
    paddingTop: "max(8px, env(safe-area-inset-top, 0px))",
    borderBottom: "1px solid var(--ft-border-subtle)",
    background: "var(--ft-surface)",
    boxSizing: "border-box",
    flexShrink: 0,
    position: "relative",
    zIndex: 30,
  };

  const navStyle: React.CSSProperties = {
    display: "flex",
    flexShrink: 0,
    borderTop: "1px solid var(--ft-border-subtle)",
    background: "var(--ft-surface)",
    paddingBottom: "env(safe-area-inset-bottom, 0px)",
    boxSizing: "border-box",
  };

  const tabStyle = (isActive: boolean): React.CSSProperties => ({
    flex: 1,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    padding: "10px 8px",
    fontSize: "0.85rem",
    fontWeight: 600,
    textDecoration: "none",
    color: isActive ? "var(--ft-text)" : "var(--ft-text-muted)",
    background: isActive ? "var(--ft-surface-raised)" : "transparent",
    borderTop: "2px solid transparent",
    boxSizing: "border-box",
  });

  return (
    <div style={shellStyle}>
      <SkipToMain />
      <header style={barStyle}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            minWidth: 0,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              flexShrink: 0,
            }}
          >
            <div
              style={{
                fontWeight: 700,
                fontSize: "1.05rem",
                letterSpacing: "0.04em",
                color: "var(--ft-text)",
              }}
            >
              {t("brand", { ns: "common" })}
            </div>
            {needRefresh ? (
              <button
                type="button"
                className="action-btn"
                onClick={() => void updateServiceWorker(true)}
                title={t("pwa.updateTitle")}
                style={{
                  background: "var(--ft-accent-soft)",
                  border: "1px solid var(--ft-accent-border)",
                  borderRadius: 6,
                  color: "var(--ft-text)",
                  cursor: "pointer",
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  padding: "2px 6px",
                  display: "inline-flex",
                  alignItems: "center",
                  whiteSpace: "nowrap",
                  lineHeight: 1.3,
                }}
              >
                {t("pwa.update")}
              </button>
            ) : null}
          </div>
          <button
            type="button"
            className="ft-btn ft-btn--ghost"
            onClick={() => triggerSync("all")}
            disabled={isSyncing}
            aria-busy={isSyncing}
            title={formatSyncStatusTitle({
              syncing: isSyncing,
              offline: labelStatus === "offline",
              wsLive: labelStatus !== "offline" && wsLive,
              lastSyncTime,
            })}
            style={{
              marginLeft: "auto",
              minWidth: 0,
              maxWidth: "72%",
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
                  stroke="var(--ft-warning)"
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
                    background:
                      labelStatus === "offline"
                        ? "var(--ft-danger-text)"
                        : "var(--ft-success)",
                  }}
                />
              )}
            </span>
            <span
              style={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                minWidth: 0,
              }}
            >
              {syncLabel}
            </span>
          </button>
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="ft-mobile-main"
        style={{
          flex: 1,
          minHeight: 0,
          overflow: "hidden",
          position: "relative",
        }}
      >
        <Outlet />
      </main>
      <nav
        aria-label={t("nav.workspace")}
        style={{ ...navStyle, position: "relative", zIndex: 20 }}
      >
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            style={({ isActive }) => tabStyle(isActive)}
          >
            {t(tab.labelKey)}
          </NavLink>
        ))}
      </nav>
      <AiChatDock dock="phone" />
    </div>
  );
}

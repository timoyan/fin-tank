import { ArrowLeftRight, LogOut } from "lucide-react";
import type React from "react";
import { useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/shared/i18n";
import { useApp } from "@/shared/model/appContext";
import { useFinanceStore } from "@/shared/model/finance/store";
import {
  formatSyncStatusLabel,
  formatSyncStatusTitle,
} from "@/shared/sync/syncStatusLabel";
import { LanguageSwitcher } from "@/shared/ui/LanguageSwitcher";

const FOOT_ICON_PROPS = {
  size: 18,
  "aria-hidden": true as const,
  style: { flexShrink: 0 },
};

const preloadExchangeRateDrawer = () => {
  void import("@/features/manage-exchange-rates");
};

export function AppHeaderFooter({
  collapsed,
  footBtn,
  onOpenRates,
}: {
  collapsed: boolean;
  footBtn: React.CSSProperties;
  onOpenRates: () => void;
}) {
  const { t, i18n } = useTranslation("shell");
  const { user, logout, syncStatus, wsLive, triggerSync } = useApp();
  const lastSyncTime = useFinanceStore((s) => s.last_sync_time);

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

  return (
    <div
      style={{
        marginTop: "auto",
        display: "flex",
        flexDirection: "column",
        gap: 8,
        paddingTop: 20,
      }}
    >
      <LanguageSwitcher
        variant="rail"
        collapsed={collapsed}
        ariaLabel={t("rail.language")}
      />
      <button
        type="button"
        onClick={onOpenRates}
        onPointerEnter={preloadExchangeRateDrawer}
        onFocus={preloadExchangeRateDrawer}
        aria-label={collapsed ? t("nav.rates") : undefined}
        title={collapsed ? t("nav.rates") : undefined}
        style={footBtn}
      >
        <ArrowLeftRight {...FOOT_ICON_PROPS} />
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
          collapsed ? (isSyncing ? t("sync.syncing") : syncLabel) : undefined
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
        <LogOut {...FOOT_ICON_PROPS} />
        {collapsed ? null : (
          <span style={{ whiteSpace: "nowrap" }}>{t("rail.logout")}</span>
        )}
      </button>
    </div>
  );
}

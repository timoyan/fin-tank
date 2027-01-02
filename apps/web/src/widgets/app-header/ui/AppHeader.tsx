import {
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Settings,
} from "lucide-react";
import type React from "react";
import { lazy, Suspense, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { NavLink } from "react-router-dom";
import { getCommandShortcutLabel } from "@/shared/lib/commandShortcut";
import { usePwaUpdate } from "@/shared/lib/pwa/pwaUpdate";
import { useUiDrawer } from "@/shared/lib/uiQuery";
import { useFinanceStore } from "@/shared/model/finance/store";
import { useCollapsibleRail } from "@/widgets/app-header/model/useCollapsibleRail";
import { AppHeaderFooter } from "./AppHeaderFooter";
import { AppHeaderNav } from "./AppHeaderNav";

const ExchangeRateDrawer = lazy(
  () => import("@/features/manage-exchange-rates"),
);

function AppHeaderExchangeRateDrawer({ onClose }: { onClose: () => void }) {
  const rates = useFinanceStore((s) => s.rates);
  return <ExchangeRateDrawer isOpen onClose={onClose} rates={rates} />;
}

const ICON_PROPS = {
  size: 18,
  "aria-hidden": true as const,
  style: { flexShrink: 0 },
};

/** Desktop rail: brand, workspace nav, tools parked at the foot. */
export default function AppHeader({
  onOpenCommandPalette,
}: {
  onOpenCommandPalette?: () => void;
}) {
  const { t } = useTranslation("shell");
  const { collapsed, toggle } = useCollapsibleRail();
  const shortcutLabel = useMemo(() => getCommandShortcutLabel(), []);
  const { needRefresh, updateServiceWorker } = usePwaUpdate();
  const { drawer, openDrawer, closeDrawer } = useUiDrawer();
  const isRatesOpen = drawer === "rates";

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
        <AppHeaderNav collapsed={collapsed} />
        <AppHeaderFooter
          collapsed={collapsed}
          footBtn={footBtn}
          onOpenRates={() => openDrawer("rates")}
        />
      </header>
      {isRatesOpen ? (
        <Suspense fallback={null}>
          <AppHeaderExchangeRateDrawer onClose={closeDrawer} />
        </Suspense>
      ) : null}
    </>
  );
}

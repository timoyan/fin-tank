import {
  BookOpen,
  CalendarClock,
  Landmark,
  LayoutDashboard,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type React from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, useLocation } from "react-router-dom";

const NAV_ICON_PROPS = {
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

export function AppHeaderNav({ collapsed }: { collapsed: boolean }) {
  const { t } = useTranslation("shell");
  const { pathname, search } = useLocation();
  const activeShare = shareChildActive(pathname, search);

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

  return (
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
            <Icon {...NAV_ICON_PROPS} />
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
              color: "color-mix(in srgb, var(--ft-on-rail) 72%, transparent)",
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
              <Icon {...NAV_ICON_PROPS} />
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
            <Icon {...NAV_ICON_PROPS} />
            {collapsed ? null : (
              <span style={{ whiteSpace: "nowrap" }}>{label}</span>
            )}
          </NavLink>
        );
      })}
    </nav>
  );
}

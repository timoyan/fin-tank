import type React from "react";
import { useTranslation } from "react-i18next";
import type { MoreTab } from "@/shared/lib/uiQuery";

export interface MoreLayoutProps {
  activeTab: MoreTab;
  onTabChange: (tab: MoreTab) => void;
  children: React.ReactNode;
}

const TAB_ITEMS: Array<{ id: MoreTab; labelKey: string }> = [
  { id: "account", labelKey: "more.tabs.account" },
  { id: "schedule", labelKey: "more.tabs.schedule" },
  { id: "retirement", labelKey: "more.tabs.retirement" },
  { id: "settings", labelKey: "more.tabs.settings" },
  { id: "rates", labelKey: "more.tabs.rates" },
];

/** 窄螢幕「更多」工作區殼：頂部 .ft-subnav 標籤列 + 內容滾動區 */
export default function MoreLayout({
  activeTab,
  onTabChange,
  children,
}: MoreLayoutProps) {
  const { t } = useTranslation("shell");
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minHeight: 0,
        width: "100%",
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      <nav className="ft-subnav" aria-label={t("more.ariaLabel")}>
        {TAB_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={activeTab === item.id}
            onClick={() => onTabChange(item.id)}
          >
            {t(item.labelKey)}
          </button>
        ))}
      </nav>
      <div
        className="ft-mobile-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          overscrollBehavior: "contain",
          boxSizing: "border-box",
          padding: "0.85rem 1rem 1rem",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {children}
      </div>
    </div>
  );
}

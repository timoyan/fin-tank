import type React from "react";
import type { MoreTab } from "@/shared/lib/uiQuery";

export interface MoreLayoutProps {
  activeTab: MoreTab;
  onTabChange: (tab: MoreTab) => void;
  children: React.ReactNode;
}

const TAB_ITEMS: Array<{ id: MoreTab; label: string }> = [
  { id: "account", label: "帳號" },
  { id: "schedule", label: "排程" },
  { id: "retirement", label: "退休" },
  { id: "settings", label: "設定" },
  { id: "rates", label: "匯率" },
];

/** 窄螢幕「更多」工作區殼：頂部 .ft-subnav 標籤列 + 內容滾動區 */
export default function MoreLayout({
  activeTab,
  onTabChange,
  children,
}: MoreLayoutProps) {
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
      <nav className="ft-subnav" aria-label="更多功能">
        {TAB_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={activeTab === item.id}
            onClick={() => onTabChange(item.id)}
          >
            {item.label}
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

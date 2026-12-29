import type React from "react";
import { tabBtnStyle } from "./portfolioBooksDrawerStyles";

export type PortfolioBookDetailTab = "capital" | "members";

type Props = {
  detailTab: PortfolioBookDetailTab;
  onDetailTabChange: (tab: PortfolioBookDetailTab) => void;
  ariaLabel?: string;
  tablistStyle?: React.CSSProperties;
  includeCapitalTab?: boolean;
};

export default function PortfolioBookDetailTabs({
  detailTab,
  onDetailTabChange,
  ariaLabel = "投資簿操作",
  tablistStyle,
  includeCapitalTab = false,
}: Props) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      style={{
        display: "flex",
        gap: 2,
        flexShrink: 0,
        borderBottom: "1px solid var(--ft-hover-wash)",
        overflowX: "auto",
        ...tablistStyle,
      }}
    >
      {includeCapitalTab ? (
        <button
          type="button"
          role="tab"
          aria-selected={detailTab === "capital"}
          onClick={() => onDetailTabChange("capital")}
          style={tabBtnStyle(detailTab === "capital")}
        >
          資本帳戶
        </button>
      ) : null}
      <button
        type="button"
        role="tab"
        aria-selected={detailTab === "members"}
        onClick={() => onDetailTabChange("members")}
        style={tabBtnStyle(detailTab === "members")}
      >
        成員與邀請
      </button>
    </div>
  );
}

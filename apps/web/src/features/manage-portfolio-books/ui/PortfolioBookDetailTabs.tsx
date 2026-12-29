import type React from "react";
import { useTranslation } from "react-i18next";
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
  ariaLabel,
  tablistStyle,
  includeCapitalTab = false,
}: Props) {
  const { t } = useTranslation("portfolioBooks");
  return (
    <div
      role="tablist"
      aria-label={ariaLabel ?? t("tabs.ariaLabel")}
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
          {t("tabs.capital")}
        </button>
      ) : null}
      <button
        type="button"
        role="tab"
        aria-selected={detailTab === "members"}
        onClick={() => onDetailTabChange("members")}
        style={tabBtnStyle(detailTab === "members")}
      >
        {t("tabs.members")}
      </button>
    </div>
  );
}

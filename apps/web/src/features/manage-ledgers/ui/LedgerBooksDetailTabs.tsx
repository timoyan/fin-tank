import type React from "react";
import { useTranslation } from "react-i18next";
import { tabBtnStyle } from "./ledgerBooksDrawerStyles";

export type LedgerDetailTabId = "expense" | "members" | "categories";

export interface LedgerBooksDetailTabsProps {
  isMobile: boolean;
  showDetailTabs: boolean;
  showExpenseTab: boolean;
  activeDetailTab: LedgerDetailTabId;
  detailTab: LedgerDetailTabId;
  setDetailTab: (tab: LedgerDetailTabId) => void;
  expensePanel: React.ReactNode;
  membersPanel: React.ReactNode;
  categoriesPanel: React.ReactNode;
}

export function LedgerBooksDetailTabStrip({
  showDetailTabs,
  showExpenseTab,
  activeDetailTab,
  setDetailTab,
}: Pick<
  LedgerBooksDetailTabsProps,
  "showDetailTabs" | "showExpenseTab" | "activeDetailTab" | "setDetailTab"
>) {
  const { t } = useTranslation("share");
  if (!showDetailTabs) return null;

  return (
    <div
      role="tablist"
      aria-label={t("tabs.ariaLabel")}
      style={{
        display: "flex",
        gap: 2,
        flexShrink: 0,
        borderBottom: "1px solid var(--ft-hover-wash)",
        overflowX: "auto",
      }}
    >
      {showExpenseTab ? (
        <button
          type="button"
          role="tab"
          aria-selected={activeDetailTab === "expense"}
          onClick={() => setDetailTab("expense")}
          style={tabBtnStyle(activeDetailTab === "expense")}
        >
          {t("tabs.expense")}
        </button>
      ) : null}
      <button
        type="button"
        role="tab"
        aria-selected={activeDetailTab === "members"}
        onClick={() => setDetailTab("members")}
        style={tabBtnStyle(activeDetailTab === "members")}
      >
        {t("tabs.members")}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeDetailTab === "categories"}
        onClick={() => setDetailTab("categories")}
        style={tabBtnStyle(activeDetailTab === "categories")}
      >
        {t("tabs.categories")}
      </button>
    </div>
  );
}

export function LedgerBooksDetailTabs({
  isMobile,
  showDetailTabs,
  showExpenseTab,
  activeDetailTab,
  expensePanel,
  membersPanel,
  categoriesPanel,
  setDetailTab,
}: LedgerBooksDetailTabsProps) {
  if (isMobile) return null;

  return (
    <div
      style={{
        minWidth: 0,
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        gap: "10px",
        overflow: "hidden",
      }}
    >
      <LedgerBooksDetailTabStrip
        showDetailTabs={showDetailTabs}
        showExpenseTab={showExpenseTab}
        activeDetailTab={activeDetailTab}
        setDetailTab={setDetailTab}
      />
      <div
        role="tabpanel"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          overscrollBehavior: "contain",
          paddingRight: 4,
        }}
      >
        {!showDetailTabs || activeDetailTab === "expense"
          ? expensePanel
          : activeDetailTab === "members"
            ? membersPanel
            : categoriesPanel}
      </div>
    </div>
  );
}

/** Resolve which tab is active given visibility flags (mirrors drawer orchestrator). */
export function resolveActiveDetailTab(
  detailTab: LedgerDetailTabId,
  showExpenseTab: boolean,
  showManageTabs: boolean,
): LedgerDetailTabId {
  if (detailTab === "expense" && !showExpenseTab) return "members";
  if (
    (detailTab === "members" || detailTab === "categories") &&
    !showManageTabs
  ) {
    return "expense";
  }
  if (!showExpenseTab && detailTab === "expense") return "members";
  return detailTab;
}

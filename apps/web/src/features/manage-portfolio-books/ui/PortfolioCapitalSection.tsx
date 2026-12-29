import { useState } from "react";
import type {
  getBookCapitalEventRows,
  PortfolioCapitalMonthByPartyResult,
} from "@/shared/model/finance/portfolioBooks";
import { PortfolioCapitalEventLedger } from "./PortfolioCapitalEventLedger";
import { PortfolioCapitalMonthlyStats } from "./PortfolioCapitalMonthlyStats";
import { tabBtnStyle } from "./portfolioBooksDrawerStyles";

type CapitalRow = ReturnType<typeof getBookCapitalEventRows>[number];

type Props = {
  rows: CapitalRow[];
  partyMonthResult: PortfolioCapitalMonthByPartyResult;
  partyOptions: { key: string; label: string }[];
  bookCcy: "TWD" | "USD";
  isMobile: boolean;
  labelForEvent: (ev: {
    member_user_id: string | null;
    participant_id: string | null;
  }) => string;
};

export function PortfolioCapitalSection({
  rows,
  partyMonthResult,
  partyOptions,
  bookCcy,
  isMobile,
  labelForEvent,
}: Props) {
  const [activeTab, setActiveTab] = useState<"details" | "monthly">("details");

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        flex: 1,
        minHeight: 0,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 16,
          flexShrink: 0,
          borderBottom: "1px solid var(--ft-hover-wash)",
        }}
      >
        <div
          role="tablist"
          aria-label="資本流水檢視切換"
          style={{ display: "flex", gap: 2 }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "details"}
            onClick={() => setActiveTab("details")}
            style={tabBtnStyle(activeTab === "details")}
          >
            明細
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "monthly"}
            onClick={() => setActiveTab("monthly")}
            style={tabBtnStyle(activeTab === "monthly")}
          >
            月統計
          </button>
        </div>
      </div>

      {activeTab === "details" ? (
        <PortfolioCapitalEventLedger
          rows={rows}
          bookCcy={bookCcy}
          isMobile={isMobile}
          labelForEvent={labelForEvent}
        />
      ) : (
        <PortfolioCapitalMonthlyStats
          partyMonthResult={partyMonthResult}
          partyOptions={partyOptions}
          bookCcy={bookCcy}
          isMobile={isMobile}
        />
      )}
    </div>
  );
}

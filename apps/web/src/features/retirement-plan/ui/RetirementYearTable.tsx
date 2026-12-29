import { useState } from "react";
import type { RetirementDisplayMode } from "@/shared/model/finance/types";
import { ft } from "@/shared/ui/tokens";
import type { RetirementYearProjectionRow } from "../lib/projectionEngine";
import {
  retirementCardTitleStyle,
  retirementHintStyle,
  retirementRowActionBtnStyle,
  retirementSectionStyle,
} from "./retirementUiStyles";

export interface RetirementYearTableProps {
  rows: readonly RetirementYearProjectionRow[];
  displayMode: RetirementDisplayMode;
}

function fmt(n: number): string {
  return Math.round(n).toLocaleString("zh-TW");
}

/**
 * Collapsible year-by-year retirement simulation breakdown switching seamlessly
 * between today's purchasing power (`real`) and nominal figures.
 */
export function RetirementYearTable({
  rows,
  displayMode,
}: RetirementYearTableProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <section
      className="glass-panel"
      aria-label="逐年資產模擬明細表"
      style={retirementSectionStyle}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <div>
          <h3 style={retirementCardTitleStyle}>
            逐年現金流與資產明細（{rows.length} 年）
          </h3>
          <p style={retirementHintStyle}>
            單位：TWD（
            {displayMode === "real" ? "今日購買力實質折現" : "名目金額"}）
          </p>
        </div>

        <button
          type="button"
          className="ft-btn ft-btn--panel"
          style={retirementRowActionBtnStyle}
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? "收合明細表" : "展開明細表"}
        </button>
      </div>

      {expanded && (
        <div className="ft-overview-table-wrap">
          <table
            className="ft-overview-table"
            style={{
              minWidth: 740,
              fontSize: "0.875rem",
              textAlign: "right",
            }}
          >
            <thead>
              <tr>
                <th style={{ textAlign: "left" }}>年齡 / 年份</th>
                <th style={{ textAlign: "right" }}>期初資產</th>
                <th style={{ textAlign: "right" }}>定期投入</th>
                <th style={{ textAlign: "right" }}>政府年金/一次領</th>
                <th style={{ textAlign: "right" }}>里程碑淨流</th>
                <th style={{ textAlign: "right" }}>生活支出</th>
                <th style={{ textAlign: "right" }}>貸款支出</th>
                <th style={{ textAlign: "right" }}>投資收益</th>
                <th style={{ textAlign: "right" }}>期末資產</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const startVal =
                  displayMode === "real"
                    ? r.startTotalReal
                    : r.startTotalNominal;
                const contribVal =
                  displayMode === "real"
                    ? r.contributionReal
                    : r.contributionNominal;
                const pensionVal =
                  displayMode === "real"
                    ? r.pensionIncomeReal + r.lumpSumInflowReal
                    : r.pensionIncomeNominal + r.lumpSumInflowNominal;
                const milestoneVal =
                  displayMode === "real"
                    ? r.milestoneNetReal
                    : r.milestoneNetNominal;
                const livingVal =
                  displayMode === "real"
                    ? r.livingExpenseReal
                    : r.livingExpenseNominal;
                const loanVal =
                  displayMode === "real"
                    ? r.loanPaymentReal
                    : r.loanPaymentNominal;
                const returnVal =
                  displayMode === "real"
                    ? r.investmentReturnReal
                    : r.investmentReturnNominal;
                const endVal =
                  displayMode === "real" ? r.endTotalReal : r.endTotalNominal;

                return (
                  <tr
                    key={r.age}
                    style={{
                      background: r.isDepleted ? ft.dangerSoft : "transparent",
                      color: r.isDepleted ? ft.dangerPale : ft.text,
                    }}
                  >
                    <td style={{ textAlign: "left" }}>
                      <strong>{r.age}歲</strong> ({r.year})
                      {r.phase === "retirement" ? " · 退" : ""}
                    </td>
                    <td>{fmt(startVal)}</td>
                    <td style={{ color: ft.accentText }}>
                      {contribVal > 0 ? `+${fmt(contribVal)}` : "—"}
                    </td>
                    <td style={{ color: ft.successPale }}>
                      {pensionVal > 0 ? `+${fmt(pensionVal)}` : "—"}
                    </td>
                    <td>
                      {milestoneVal === 0
                        ? "—"
                        : milestoneVal > 0
                          ? `+${fmt(milestoneVal)}`
                          : fmt(milestoneVal)}
                    </td>
                    <td>{livingVal > 0 ? `-${fmt(livingVal)}` : "—"}</td>
                    <td>{loanVal > 0 ? `-${fmt(loanVal)}` : "—"}</td>
                    <td>{fmt(returnVal)}</td>
                    <td
                      style={{
                        fontWeight: 600,
                        color: endVal <= 0 ? ft.dangerPale : ft.text,
                      }}
                    >
                      {fmt(endVal)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

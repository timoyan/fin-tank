import { useState } from "react";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation("retirement");
  const [expanded, setExpanded] = useState(false);

  return (
    <section
      className="glass-panel"
      aria-label={t("table.sectionAria")}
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
            {t("table.title", { count: rows.length })}
          </h3>
          <p style={retirementHintStyle}>
            {t("table.unit", {
              mode:
                displayMode === "real"
                  ? t("table.modeReal")
                  : t("table.modeNominal"),
            })}
          </p>
        </div>

        <button
          type="button"
          className="ft-btn ft-btn--panel"
          style={retirementRowActionBtnStyle}
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? t("table.collapse") : t("table.expand")}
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
                <th style={{ textAlign: "left" }}>{t("table.colAgeYear")}</th>
                <th style={{ textAlign: "right" }}>{t("table.colStart")}</th>
                <th style={{ textAlign: "right" }}>{t("table.colContrib")}</th>
                <th style={{ textAlign: "right" }}>{t("table.colPension")}</th>
                <th style={{ textAlign: "right" }}>
                  {t("table.colMilestone")}
                </th>
                <th style={{ textAlign: "right" }}>{t("table.colLiving")}</th>
                <th style={{ textAlign: "right" }}>{t("table.colLoan")}</th>
                <th style={{ textAlign: "right" }}>{t("table.colReturn")}</th>
                <th style={{ textAlign: "right" }}>{t("table.colEnd")}</th>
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
                      <strong>{t("kpi.ageYears", { age: r.age })}</strong> (
                      {r.year})
                      {r.phase === "retirement" ? t("table.retiredBadge") : ""}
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

import { useTranslation } from "react-i18next";
import { formatNumber } from "@/shared/i18n";
import { ft } from "@/shared/ui/tokens";
import type { RetirementVerdict } from "../lib/verdictSummary";
import { retirementSectionStyle, tabularNumStyle } from "./retirementUiStyles";

export interface RetirementVerdictBannerProps {
  verdict: RetirementVerdict;
}

function fmtTwd(amount: number | undefined): string {
  return `NT$ ${formatNumber(Math.round(amount ?? 0))}`;
}

/**
 * Top one-line conclusion banner summarizing retirement readiness in plain
 * language, plus a compact 3-step quick-start guide when starting from zero.
 */
export function RetirementVerdictBanner({
  verdict,
}: RetirementVerdictBannerProps) {
  const { t } = useTranslation("retirement");

  const accentBorder =
    verdict.tone === "warning"
      ? ft.dangerBorder
      : verdict.tone === "positive"
        ? ft.accentBorder
        : ft.borderMuted;

  const badgeColor =
    verdict.tone === "warning"
      ? ft.dangerPale
      : verdict.tone === "positive"
        ? ft.successPale
        : ft.warningText;

  const badgeLabel =
    verdict.tone === "warning"
      ? t("verdict.badgeWarning")
      : verdict.tone === "positive"
        ? t("verdict.badgePositive")
        : t("verdict.badgeNeutral");

  const checkpointLabel =
    verdict.params.checkpoint === "retirement_age"
      ? t("kpi.checkpointNameRetire")
      : t("kpi.checkpointNameLife");

  let message = "";
  switch (verdict.variant) {
    case "already_retired":
      message = t("verdict.alreadyRetired", {
        retireAge: verdict.params.retireAge,
        lifeAge: verdict.params.lifeExpectancyAge,
        ending: fmtTwd(verdict.params.endingTwd),
      });
      break;
    case "pension_covered":
      message = t("verdict.pensionCovered", {
        pension: fmtTwd(verdict.params.monthlyPensionTwd),
      });
      break;
    case "living_on_track":
      message = t("verdict.livingOnTrack", {
        achievableAge: verdict.params.achievableAge,
        lifeAge: verdict.params.lifeExpectancyAge,
        ending: fmtTwd(verdict.params.endingTwd),
      });
      break;
    case "living_depletes":
      message = t("verdict.livingDepletes", {
        retireAge: verdict.params.retireAge,
        depletionAge: verdict.params.depletionAge,
      });
      break;
    case "living_shortfall":
      message = t("verdict.livingShortfall", {
        retireAge: verdict.params.retireAge,
        gap: fmtTwd(verdict.params.gapTwd),
      });
      break;
    case "passive_met":
      message = t("verdict.passiveMet", {
        monthly: fmtTwd(verdict.params.monthlyPassiveTwd),
        target: fmtTwd(verdict.params.targetMonthlyTwd),
      });
      break;
    case "passive_gap":
      message = t("verdict.passiveGap", {
        monthly: fmtTwd(verdict.params.monthlyPassiveTwd),
        target: fmtTwd(verdict.params.targetMonthlyTwd),
        gap: fmtTwd(verdict.params.gapTwd),
      });
      break;
    case "final_met":
      message = t("verdict.finalMet", {
        checkpoint: checkpointLabel,
        projected: fmtTwd(verdict.params.projectedTwd),
        surplus: fmtTwd(verdict.params.endingTwd),
      });
      break;
    case "final_gap":
      message = t("verdict.finalGap", {
        checkpoint: checkpointLabel,
        projected: fmtTwd(verdict.params.projectedTwd),
        gap: fmtTwd(verdict.params.gapTwd),
      });
      break;
  }

  return (
    <section
      className="glass-panel"
      aria-label={t("verdict.sectionAria")}
      style={{
        ...retirementSectionStyle,
        borderColor: accentBorder,
        gap: "12px",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "10px 12px",
        }}
      >
        <span
          style={{
            fontSize: "0.75rem",
            fontWeight: 700,
            padding: "3px 10px",
            borderRadius: 999,
            background:
              verdict.tone === "warning" ? ft.dangerSoft : ft.accentSoft,
            border: `1px solid ${accentBorder}`,
            color: badgeColor,
            lineHeight: 1.4,
            flexShrink: 0,
          }}
        >
          {badgeLabel}
        </span>
        <p
          style={{
            ...tabularNumStyle,
            margin: 0,
            fontSize: "1rem",
            fontWeight: 600,
            color: ft.text,
            lineHeight: 1.5,
          }}
        >
          {message}
        </p>
      </div>

      {verdict.showQuickStartGuide && (
        <section
          className="glass-panel-light"
          aria-label={t("verdict.quickStartAria")}
          style={{
            padding: "12px 14px",
            borderRadius: ft.radiusMd,
            display: "grid",
            gap: "6px",
          }}
        >
          <div
            style={{
              fontSize: "0.8125rem",
              fontWeight: 700,
              color: ft.accentText,
            }}
          >
            {t("verdict.quickStartTitle")}
          </div>
          <ol
            style={{
              margin: 0,
              paddingLeft: "18px",
              display: "grid",
              gap: "4px",
              fontSize: "0.8125rem",
              color: ft.textSecondary,
              lineHeight: 1.5,
            }}
          >
            <li>{t("verdict.quickStartStep1")}</li>
            <li>{t("verdict.quickStartStep2")}</li>
            <li>{t("verdict.quickStartStep3")}</li>
          </ol>
        </section>
      )}
    </section>
  );
}

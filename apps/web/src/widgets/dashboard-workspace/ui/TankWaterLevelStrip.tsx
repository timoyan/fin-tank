import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { formatMoney } from "@/shared/lib/formatMoney";
import type { DashboardTankStripModel } from "./dashboardTankSnapshots";

export type TankWaterLevelStripProps = {
  model: DashboardTankStripModel;
  expanded: boolean;
  onToggleExpand: () => void;
  loading?: boolean;
};

const TANK_SKELETON_KEYS = ["sk-1", "sk-2", "sk-3", "sk-4"] as const;

/**
 * Tank Water-Level strip:
 * - Desktop (`>= 768px`): 1 row of up to 4 prioritized tanks by default,
 *   with an in-place expand/collapse toggle showing total count.
 * - Mobile (`< 768px`): single-row horizontal scroll-snap carousel.
 */
export function TankWaterLevelStrip({
  model,
  expanded,
  onToggleExpand,
  loading = false,
}: TankWaterLevelStripProps) {
  const { t } = useTranslation("dashboard");
  const hasOverflow = model.hiddenCount > 0;
  const displayed = expanded ? model.all : model.visibleDefault;

  return (
    <section
      className="ft-overview-tanks"
      aria-label={t("tanks.title")}
      data-expanded={expanded ? "true" : "false"}
    >
      <div className="ft-overview-section-head">
        <h2 className="ft-overview-panel-title">{t("tanks.title")}</h2>
        <div className="ft-overview-section-actions">
          {hasOverflow ? (
            <button
              type="button"
              className="ft-overview-tanks-toggle"
              aria-expanded={expanded}
              onClick={onToggleExpand}
            >
              {expanded
                ? t("tanks.collapse")
                : t("tanks.showAll", { count: model.all.length })}
            </button>
          ) : null}
          <Link to="/personal" className="ft-overview-section-link">
            {t("tanks.manageLink")} →
          </Link>
        </div>
      </div>

      {loading && model.all.length === 0 ? (
        <div
          className="ft-overview-tanks-grid"
          aria-busy="true"
          data-testid="tanks-skeleton"
        >
          {TANK_SKELETON_KEYS.map((key) => (
            <div
              key={key}
              className="ft-overview-skeleton-card"
              aria-hidden="true"
            >
              <div className="ft-overview-skeleton-line" data-size="sm" />
              <div className="ft-overview-skeleton-line" data-size="lg" />
              <div className="ft-overview-skeleton-bar" />
            </div>
          ))}
        </div>
      ) : model.all.length === 0 ? (
        <div className="ft-overview-tanks-empty">
          <span>{t("tanks.empty")}</span>
          <Link to="/personal" className="ft-overview-section-link">
            {t("tanks.addFirst")} →
          </Link>
        </div>
      ) : (
        <div className="ft-overview-tanks-grid">
          {displayed.map((tank) => {
            const showTwdSub = tank.currency !== "TWD";
            return (
              <Link
                key={tank.id}
                to="/personal"
                className="ft-overview-tank-card"
                aria-label={t("tanks.cardAria", {
                  name: tank.displayName,
                  type: tank.typeLabel,
                  balance: formatMoney(tank.balance, tank.currency),
                })}
              >
                <div className="ft-overview-tank-head">
                  <span
                    className="ft-overview-tank-name"
                    title={tank.displayName}
                  >
                    {tank.displayName}
                  </span>
                  <span className="ft-overview-tank-type">
                    {tank.typeLabel}
                  </span>
                </div>

                <div className="ft-overview-tank-balance-row">
                  <span
                    className="ft-overview-tank-balance"
                    data-out={tank.balance < 0 ? "true" : undefined}
                  >
                    {formatMoney(tank.balance, tank.currency)}
                  </span>
                  {tank.sharePercent !== null ? (
                    <span className="ft-overview-tank-share">
                      {t("tanks.sharePercent", { percent: tank.sharePercent })}
                    </span>
                  ) : null}
                </div>

                {showTwdSub ? (
                  <span className="ft-overview-tank-sub">
                    {t("tanks.twdEquivalent", {
                      twd: formatMoney(tank.twdBalance, "TWD"),
                    })}
                  </span>
                ) : null}

                <div className="ft-overview-water-track" aria-hidden="true">
                  <div
                    className="ft-overview-water-fill"
                    style={{ width: `${tank.barPercent}%` }}
                  />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

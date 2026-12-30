import { type KeyboardEvent, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { formatMoney } from "@/shared/lib/formatMoney";
import type {
  ActivityFilter,
  DashboardActivityRow,
} from "./dashboardActivityRows";

const FILTER_OPTIONS: readonly ActivityFilter[] = [
  "all",
  "expense",
  "income",
  "invest",
];

function shortDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  return `${match[2]}/${match[3]}`;
}

export type MonthlyActivityPanelProps = {
  rows: readonly DashboardActivityRow[];
  filter: ActivityFilter;
  onFilterChange: (next: ActivityFilter) => void;
  loading: boolean;
  recentStatsError: string | null;
};

/**
 * Enriched Monthly Activity panel:
 * 5-column responsive table (Date, Summary link, Category, Tank, Amount)
 * with All / Expense / Income / Investment filter tabs and View all link.
 */
const ACTIVITY_PANEL_ID = "ft-overview-activity-panel";
const ACTIVITY_SKELETON_KEYS = [
  "sk-1",
  "sk-2",
  "sk-3",
  "sk-4",
  "sk-5",
] as const;

function activityTabId(option: ActivityFilter): string {
  return `ft-overview-activity-tab-${option}`;
}

export function MonthlyActivityPanel({
  rows,
  filter,
  onFilterChange,
  loading,
  recentStatsError,
}: MonthlyActivityPanelProps) {
  const { t } = useTranslation("dashboard");
  const tabRefs = useRef<
    Partial<Record<ActivityFilter, HTMLButtonElement | null>>
  >({});

  function handleTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) {
    let nextIndex = -1;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % FILTER_OPTIONS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex =
        (currentIndex - 1 + FILTER_OPTIONS.length) % FILTER_OPTIONS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = FILTER_OPTIONS.length - 1;
    }
    if (nextIndex === -1) return;
    event.preventDefault();
    const nextOption = FILTER_OPTIONS[nextIndex];
    onFilterChange(nextOption);
    tabRefs.current[nextOption]?.focus();
  }

  return (
    <section
      className="ft-overview-cash"
      aria-busy={loading || undefined}
      aria-label={t("cash.title")}
    >
      <div className="ft-overview-section-head ft-overview-activity-head">
        <div className="ft-overview-activity-title-row">
          <h2 className="ft-overview-panel-title">{t("cash.title")}</h2>
          <Link to="/personal" className="ft-overview-section-link">
            {t("cash.viewAll")} →
          </Link>
        </div>
        <div
          className="ft-overview-tabs"
          role="tablist"
          aria-label={t("cash.tabsAria")}
        >
          {FILTER_OPTIONS.map((option, index) => {
            const active = filter === option;
            return (
              <button
                key={option}
                ref={(el) => {
                  tabRefs.current[option] = el;
                }}
                id={activityTabId(option)}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={ACTIVITY_PANEL_ID}
                tabIndex={active ? 0 : -1}
                data-active={active ? "true" : "false"}
                className="ft-overview-tab"
                onClick={() => onFilterChange(option)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                {t(`cash.tabs.${option}`)}
              </button>
            );
          })}
        </div>
      </div>

      {recentStatsError ? (
        <p
          role="alert"
          aria-live="assertive"
          className="ft-overview-inline-error"
        >
          {recentStatsError}
        </p>
      ) : null}

      <div
        id={ACTIVITY_PANEL_ID}
        role="tabpanel"
        aria-labelledby={activityTabId(filter)}
        className="ft-overview-table-wrap"
      >
        <table className="ft-overview-table">
          <caption className="ft-sr-only">{t("cash.caption")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("cash.columns.date")}</th>
              <th scope="col">{t("cash.columns.summary")}</th>
              <th scope="col" className="ft-overview-col-category">
                {t("cash.columns.category")}
              </th>
              <th scope="col" className="ft-overview-col-tank">
                {t("cash.columns.tank")}
              </th>
              <th scope="col">{t("cash.columns.amount")}</th>
            </tr>
          </thead>
          <tbody
            data-testid={
              loading && rows.length === 0 ? "activity-skeleton" : undefined
            }
          >
            {loading && rows.length === 0 ? (
              ACTIVITY_SKELETON_KEYS.map((key) => (
                // biome-ignore lint/a11y/noAriaHiddenOnFocusable: skeleton row is non-interactive placeholder
                <tr
                  key={key}
                  className="ft-overview-skeleton-item"
                  aria-hidden="true"
                >
                  <td className="ft-overview-table-skeleton-cell">
                    <div className="ft-overview-skeleton-line" data-size="sm" />
                  </td>
                  <td className="ft-overview-table-skeleton-cell">
                    <div className="ft-overview-skeleton-line" data-size="lg" />
                  </td>
                  <td className="ft-overview-col-category ft-overview-table-skeleton-cell">
                    <div className="ft-overview-skeleton-line" data-size="sm" />
                  </td>
                  <td className="ft-overview-col-tank ft-overview-table-skeleton-cell">
                    <div className="ft-overview-skeleton-line" data-size="sm" />
                  </td>
                  <td className="ft-overview-table-skeleton-cell">
                    <div className="ft-overview-skeleton-line" data-size="sm" />
                  </td>
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="ft-overview-table-empty">
                  {t(`cash.emptyByFilter.${filter}`)}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={row.id}
                  data-out={row.amount < 0 ? "true" : undefined}
                  data-kind={row.filterKind}
                >
                  <td>{shortDate(row.date)}</td>
                  <td>
                    <Link
                      to={`/personal?tx=${encodeURIComponent(row.id)}`}
                      className="ft-overview-tx-link"
                      aria-label={t("cash.editLinkAria", {
                        summary: row.summary,
                      })}
                    >
                      <span>{row.summary}</span>
                      {row.tankLabel ? (
                        <span className="ft-overview-tank-inline">
                          {row.tankLabel}
                        </span>
                      ) : null}
                    </Link>
                  </td>
                  <td className="ft-overview-col-category">
                    <span
                      className="ft-overview-cat-badge"
                      data-invest={
                        row.filterKind === "invest" ? "true" : undefined
                      }
                    >
                      {row.categoryLabel}
                    </span>
                  </td>
                  <td className="ft-overview-col-tank">
                    {row.tankLabel ?? "—"}
                  </td>
                  <td>{formatMoney(row.amount, row.currency)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

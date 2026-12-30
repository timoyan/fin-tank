import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { formatMoney } from "@/shared/lib/formatMoney";
import type { DashboardSharedBookRow } from "@/shared/model/finance/portfolioBooks";
import {
  type DashboardActiveLedgerRow,
  formatSharedHoldingAmount,
} from "./useDashboardWorkspace";

export type SharedCompactCardProps = {
  activeLedgers: readonly DashboardActiveLedgerRow[];
  activeSharedBooks: readonly DashboardSharedBookRow[];
  sharedLoadError: string | null;
  loading?: boolean;
};

const SHARED_SKELETON_KEYS = ["sk-1", "sk-2"] as const;

/**
 * Compact Shared card with explicit "Excluded from tanks" ("不進水箱") badge.
 * Never stretches across the full column height when empty.
 */
export function SharedCompactCard({
  activeLedgers,
  activeSharedBooks,
  sharedLoadError,
  loading = false,
}: SharedCompactCardProps) {
  const { t } = useTranslation("dashboard");
  const hasShared = activeLedgers.length > 0 || activeSharedBooks.length > 0;

  return (
    <aside
      className="ft-overview-shared"
      aria-busy={loading || undefined}
      aria-label={t("shared.title")}
    >
      <div className="ft-overview-section-head">
        <h2 className="ft-overview-panel-title">{t("shared.title")}</h2>
        <span className="ft-overview-excluded-badge">
          {t("shared.excludedBadge")}
        </span>
      </div>

      {sharedLoadError ? (
        <p
          role="alert"
          aria-live="assertive"
          className="ft-overview-inline-error"
        >
          {sharedLoadError}
        </p>
      ) : null}

      {loading && !hasShared ? (
        <div
          className="ft-overview-shared-skeleton"
          data-testid="shared-skeleton"
          aria-hidden="true"
        >
          {SHARED_SKELETON_KEYS.map((key) => (
            <div
              key={key}
              className="ft-overview-skeleton-item ft-overview-shared-skeleton-row"
            >
              <div className="ft-overview-skeleton-line" data-size="sm" />
              <div className="ft-overview-skeleton-line" data-size="xs" />
            </div>
          ))}
        </div>
      ) : hasShared ? (
        <div className="ft-overview-shared-body">
          {activeLedgers.length > 0 ? (
            <div className="ft-overview-shared-block">
              <h3>{t("shared.ledgers")}</h3>
              {activeLedgers.map((ledger) => (
                <Link
                  key={ledger.id}
                  to={`/share?ledger=${encodeURIComponent(ledger.id)}`}
                  className="ft-overview-shared-link"
                >
                  <span>{ledger.name}</span>
                  <span>{formatMoney(ledger.netTWD, "TWD")}</span>
                </Link>
              ))}
            </div>
          ) : null}
          {activeSharedBooks.length > 0 ? (
            <div className="ft-overview-shared-block">
              <h3>{t("shared.books")}</h3>
              {activeSharedBooks.map((book) => (
                <Link
                  key={book.id}
                  to={`/share?book=${encodeURIComponent(book.id)}`}
                  className="ft-overview-shared-link"
                >
                  <span>{book.name}</span>
                  <span>
                    {formatSharedHoldingAmount(
                      book.totalEquity,
                      book.totalEquityTwd,
                      book.currency,
                    )}
                  </span>
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <p className="ft-overview-shared-empty">{t("shared.empty")}</p>
      )}
    </aside>
  );
}

import { Pencil, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { displayMoney } from "@/shared/lib/displayMoney";
import type { NetWorthSnapshotRecord } from "@/shared/model/finance/netWorthHistory";
import { ft } from "@/shared/ui/tokens";

export interface NetWorthSnapshotListProps {
  snapshots: ReadonlyArray<NetWorthSnapshotRecord>;
  deductLoans: boolean;
  showLoans: boolean;
  amountsVisible: boolean;
  disabled?: boolean;
  onEdit: (snapshot: NetWorthSnapshotRecord) => void;
  onDelete: (snapshot: NetWorthSnapshotRecord) => void;
}

function sourceBadgeStyle(source: "auto" | "manual") {
  return {
    fontSize: "0.7rem",
    padding: "2px 6px",
    borderRadius: ft.radiusSm,
    background: source === "manual" ? ft.accentSoft : ft.hoverWash,
    color: source === "manual" ? ft.accentText : ft.textMuted,
    fontWeight: 600,
    whiteSpace: "nowrap" as const,
  };
}

export function NetWorthSnapshotList({
  snapshots,
  deductLoans,
  showLoans,
  amountsVisible,
  disabled = false,
  onEdit,
  onDelete,
}: NetWorthSnapshotListProps) {
  const { t } = useTranslation("report");
  if (snapshots.length === 0) return null;

  const descending = [...snapshots].reverse();

  return (
    <section
      className="glass-panel"
      aria-label={t("netWorth.listAria")}
      style={{
        padding: "1rem",
        display: "flex",
        flexDirection: "column",
        gap: "0.75rem",
        minWidth: 0,
      }}
    >
      <h3
        style={{
          margin: 0,
          fontSize: "0.95rem",
          fontWeight: 600,
          color: ft.text,
        }}
      >
        {t("netWorth.listTitle", { count: descending.length })}
      </h3>

      {/* Desktop Table */}
      <div className="hidden md:block" style={{ overflowX: "auto" }}>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: "0.84rem",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <thead>
            <tr
              style={{
                borderBottom: `1px solid ${ft.border}`,
                color: ft.textMuted,
                textAlign: "right",
              }}
            >
              <th style={{ textAlign: "left", padding: "8px 6px" }}>
                {t("netWorth.colMonth")}
              </th>
              <th style={{ padding: "8px 6px" }}>{t("netWorth.colTanks")}</th>
              <th style={{ padding: "8px 6px" }}>
                {t("netWorth.colPortfolio")}
              </th>
              <th style={{ padding: "8px 6px" }}>{t("netWorth.colShared")}</th>
              {showLoans ? (
                <th style={{ padding: "8px 6px" }}>{t("netWorth.colLoans")}</th>
              ) : null}
              <th style={{ padding: "8px 6px" }}>
                {deductLoans
                  ? t("netWorth.netAfterLoansLabel")
                  : t("netWorth.netTotalLabel")}
              </th>
              <th style={{ textAlign: "center", padding: "8px 6px" }}>
                {t("netWorth.colSource")}
              </th>
              <th style={{ textAlign: "right", padding: "8px 6px" }}>
                {t("netWorth.colActions")}
              </th>
            </tr>
          </thead>
          <tbody>
            {descending.map((row) => {
              const primary = deductLoans
                ? row.net_after_loans_twd
                : row.total_twd;
              return (
                <tr
                  key={row.year_month}
                  style={{ borderBottom: `1px solid ${ft.borderSubtle}` }}
                >
                  <td
                    style={{
                      textAlign: "left",
                      padding: "10px 6px",
                      fontWeight: 600,
                      color: ft.text,
                    }}
                  >
                    {row.year_month}
                  </td>
                  <td style={{ textAlign: "right", padding: "10px 6px" }}>
                    {displayMoney(amountsVisible, row.tanks_twd, "TWD")}
                  </td>
                  <td style={{ textAlign: "right", padding: "10px 6px" }}>
                    {displayMoney(amountsVisible, row.portfolio_twd, "TWD")}
                  </td>
                  <td style={{ textAlign: "right", padding: "10px 6px" }}>
                    {displayMoney(amountsVisible, row.shared_books_twd, "TWD")}
                  </td>
                  {showLoans ? (
                    <td
                      style={{
                        textAlign: "right",
                        padding: "10px 6px",
                        color: ft.warningText,
                      }}
                    >
                      {displayMoney(amountsVisible, row.loans_twd, "TWD")}
                    </td>
                  ) : null}
                  <td
                    style={{
                      textAlign: "right",
                      padding: "10px 6px",
                      fontWeight: 700,
                      color: primary < 0 ? ft.danger : ft.accentText,
                    }}
                  >
                    {displayMoney(amountsVisible, primary, "TWD")}
                  </td>
                  <td style={{ textAlign: "center", padding: "10px 6px" }}>
                    <span style={sourceBadgeStyle(row.source)}>
                      {row.source === "manual"
                        ? t("netWorth.sourceManual")
                        : t("netWorth.sourceAuto")}
                    </span>
                  </td>
                  <td style={{ textAlign: "right", padding: "10px 6px" }}>
                    <div
                      style={{
                        display: "inline-flex",
                        gap: "6px",
                        alignItems: "center",
                      }}
                    >
                      <button
                        type="button"
                        aria-label={t("netWorth.editAria", {
                          month: row.year_month,
                        })}
                        disabled={disabled}
                        onClick={() => onEdit(row)}
                        className="ft-btn"
                        style={{
                          padding: "4px 8px",
                          minHeight: "32px",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                        }}
                      >
                        <Pencil size={13} aria-hidden />
                        {t("netWorth.edit")}
                      </button>
                      <button
                        type="button"
                        aria-label={t("netWorth.deleteAria", {
                          month: row.year_month,
                        })}
                        disabled={disabled}
                        onClick={() => onDelete(row)}
                        className="ft-btn"
                        style={{
                          padding: "4px 8px",
                          minHeight: "32px",
                          color: ft.danger,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                        }}
                      >
                        <Trash2 size={13} aria-hidden />
                        {t("netWorth.delete")}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked Cards (>= 375px zero overflow) */}
      <ul
        className="block md:hidden"
        style={{
          listStyle: "none",
          margin: 0,
          padding: 0,
        }}
      >
        {descending.map((row) => {
          const primary = deductLoans ? row.net_after_loans_twd : row.total_twd;
          return (
            <li
              key={row.year_month}
              style={{
                padding: "12px",
                marginBottom: "8px",
                borderRadius: ft.radiusMd,
                border: `1px solid ${ft.borderSubtle}`,
                background: ft.glassBg,
                display: "flex",
                flexDirection: "column",
                gap: "8px",
                minWidth: 0,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <div
                  style={{ display: "flex", alignItems: "center", gap: "8px" }}
                >
                  <strong style={{ color: ft.text, fontSize: "0.92rem" }}>
                    {row.year_month}
                  </strong>
                  <span style={sourceBadgeStyle(row.source)}>
                    {row.source === "manual"
                      ? t("netWorth.sourceManual")
                      : t("netWorth.sourceAuto")}
                  </span>
                </div>
                <strong
                  style={{
                    fontSize: "0.95rem",
                    fontVariantNumeric: "tabular-nums",
                    color: primary < 0 ? ft.danger : ft.accentText,
                  }}
                >
                  {displayMoney(amountsVisible, primary, "TWD")}
                </strong>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "4px 12px",
                  fontSize: "0.78rem",
                  color: ft.textMuted,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                <div>
                  {t("netWorth.tanksLabel")}{" "}
                  {displayMoney(amountsVisible, row.tanks_twd, "TWD")}
                </div>
                <div>
                  {t("netWorth.portfolioLabel")}{" "}
                  {displayMoney(amountsVisible, row.portfolio_twd, "TWD")}
                </div>
                <div>
                  {t("netWorth.sharedLabel")}{" "}
                  {displayMoney(amountsVisible, row.shared_books_twd, "TWD")}
                </div>
                {showLoans ? (
                  <div style={{ color: ft.warningText }}>
                    {t("netWorth.loansLabel")}{" "}
                    {displayMoney(amountsVisible, row.loans_twd, "TWD")}
                  </div>
                ) : null}
              </div>

              <div
                style={{
                  display: "flex",
                  gap: "8px",
                  justifyContent: "flex-end",
                }}
              >
                <button
                  type="button"
                  aria-label={t("netWorth.editAria", {
                    month: row.year_month,
                  })}
                  disabled={disabled}
                  onClick={() => onEdit(row)}
                  className="ft-btn"
                  style={{ minHeight: "44px", padding: "0 14px" }}
                >
                  {t("netWorth.edit")}
                </button>
                <button
                  type="button"
                  aria-label={t("netWorth.deleteAria", {
                    month: row.year_month,
                  })}
                  disabled={disabled}
                  onClick={() => onDelete(row)}
                  className="ft-btn"
                  style={{
                    minHeight: "44px",
                    padding: "0 14px",
                    color: ft.danger,
                  }}
                >
                  {t("netWorth.delete")}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

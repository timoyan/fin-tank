import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import type { getBookPartyCapitalYearViews } from "@/shared/model/finance/portfolioBooks";

type YearView = ReturnType<typeof getBookPartyCapitalYearViews>[number];

type PortfolioCapitalYearTablesProps = {
  yearViews: YearView[];
  bookCcy: "TWD" | "USD";
  isMobile: boolean;
};

export function PortfolioCapitalYearTables({
  yearViews,
  bookCcy,
  isMobile,
}: PortfolioCapitalYearTablesProps) {
  const { t } = useTranslation("portfolioBooks");
  if (yearViews.length === 0) {
    return (
      <p
        style={{ margin: 0, fontSize: "0.8rem", color: "var(--ft-text-faint)" }}
      >
        {t("capital.noParties")}
      </p>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
        minHeight: 0,
      }}
    >
      {yearViews.map((v) => (
        <div
          key={v.partyKey}
          style={{
            padding: isMobile ? "10px 12px" : "10px 12px",
            borderRadius: 8,
            border: "1px solid var(--ft-hover-wash)",
            background: "var(--ft-glass-bg)",
            fontSize: "0.75rem",
            color: "var(--ft-text-secondary)",
          }}
        >
          <div
            style={{
              fontWeight: 600,
              fontSize: "0.85rem",
              color: "var(--ft-accent-pale)",
              marginBottom: 8,
            }}
          >
            {v.label}
          </div>
          {v.years.length === 0 ? (
            <p style={{ margin: 0, color: "var(--ft-text-faint)" }}>
              {t("capital.noPartyEvents")}
            </p>
          ) : isMobile ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              {v.years.map((y) => (
                <div
                  key={y.year}
                  style={{
                    padding: "8px 10px",
                    borderRadius: 6,
                    background: "var(--ft-surface)",
                    border: "1px solid var(--ft-hover-wash)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  {/* 年份 與 持有/報酬 頂部摘要 */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      borderBottom: "1px solid var(--ft-hover-wash)",
                      paddingBottom: 4,
                    }}
                  >
                    <span
                      style={{
                        fontWeight: 700,
                        fontSize: "0.85rem",
                        color: "var(--ft-text)",
                      }}
                    >
                      {t("capital.yearSuffix", { year: y.year })}
                    </span>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontSize: "0.75rem",
                      }}
                    >
                      <span>
                        <span style={{ color: "var(--ft-text-muted)" }}>
                          {t("capital.colEquity")}:{" "}
                        </span>
                        <strong
                          style={{
                            color: "var(--ft-accent-text)",
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {formatMoney(y.equity, bookCcy)}
                        </strong>
                      </span>
                      <span
                        style={{
                          padding: "1px 6px",
                          borderRadius: 4,
                          fontSize: "0.7rem",
                          fontWeight: 600,
                          background:
                            (y.returnPct ?? 0) >= 0
                              ? "var(--ft-accent-soft)"
                              : "var(--ft-danger-soft)",
                          color:
                            (y.returnPct ?? 0) >= 0
                              ? "var(--ft-success-pale)"
                              : "var(--ft-danger-pale)",
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {y.returnPct == null
                          ? "—"
                          : `${(y.returnPct >= 0 ? "+" : "") + y.returnPct.toFixed(2)}%`}
                      </span>
                    </div>
                  </div>

                  {/* 2x2 緊湊數據網格：年初本金、增資/減資、獲利 */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "4px 12px",
                      fontSize: "0.75rem",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span style={{ color: "var(--ft-text-muted)" }}>
                        {t("capital.colOpening")}
                      </span>
                      <span>{formatMoney(y.opening, bookCcy)}</span>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span style={{ color: "var(--ft-text-muted)" }}>
                        {t("capital.colContributeWithdraw")}
                      </span>
                      <span>
                        {formatMoney(y.contribute, bookCcy)}
                        {y.withdraw > 0
                          ? ` / -${formatMoney(y.withdraw, bookCcy)}`
                          : ""}
                      </span>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gridColumn: "1 / -1",
                      }}
                    >
                      <span style={{ color: "var(--ft-text-muted)" }}>
                        {t("capital.colYearPnl")}
                      </span>
                      <span
                        style={{
                          fontWeight: 600,
                          color:
                            y.pnl >= 0
                              ? "var(--ft-success-pale)"
                              : "var(--ft-danger-pale)",
                        }}
                      >
                        {formatMoney(y.pnl, bookCcy, { signed: true })}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div
              style={{
                overflowX: "auto",
                WebkitOverflowScrolling: "touch",
              }}
            >
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  minWidth: 420,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                <thead>
                  <tr
                    style={{
                      color: "var(--ft-text-muted)",
                      textAlign: "right",
                    }}
                  >
                    <th
                      style={{
                        textAlign: "left",
                        fontWeight: 500,
                        padding: "2px 6px 6px 0",
                      }}
                    >
                      {t("capital.colYear")}
                    </th>
                    <th style={{ fontWeight: 500, padding: "2px 6px" }}>
                      {t("capital.colOpening")}
                    </th>
                    <th style={{ fontWeight: 500, padding: "2px 6px" }}>
                      {t("capital.colContribute")}
                    </th>
                    <th style={{ fontWeight: 500, padding: "2px 6px" }}>
                      {t("capital.colWithdraw")}
                    </th>
                    <th style={{ fontWeight: 500, padding: "2px 6px" }}>
                      {t("capital.colPnl")}
                    </th>
                    <th style={{ fontWeight: 500, padding: "2px 6px" }}>
                      {t("capital.colEquity")}
                    </th>
                    <th
                      style={{
                        fontWeight: 500,
                        padding: "2px 0 6px 6px",
                      }}
                    >
                      {t("capital.colReturn")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {v.years.map((y) => (
                    <tr key={y.year}>
                      <td
                        style={{
                          textAlign: "left",
                          padding: "3px 6px 3px 0",
                          color: "var(--ft-text-dim)",
                        }}
                      >
                        {y.year}
                      </td>
                      <td style={{ textAlign: "right", padding: "3px 6px" }}>
                        {formatMoney(y.opening, bookCcy)}
                      </td>
                      <td style={{ textAlign: "right", padding: "3px 6px" }}>
                        {formatMoney(y.contribute, bookCcy)}
                      </td>
                      <td style={{ textAlign: "right", padding: "3px 6px" }}>
                        {formatMoney(y.withdraw, bookCcy)}
                      </td>
                      <td
                        style={{
                          textAlign: "right",
                          padding: "3px 6px",
                          color:
                            y.pnl >= 0
                              ? "var(--ft-success-pale)"
                              : "var(--ft-danger-pale)",
                        }}
                      >
                        {formatMoney(y.pnl, bookCcy, { signed: true })}
                      </td>
                      <td style={{ textAlign: "right", padding: "3px 6px" }}>
                        {formatMoney(y.equity, bookCcy)}
                      </td>
                      <td
                        style={{
                          textAlign: "right",
                          padding: "3px 0 3px 6px",
                          color: "var(--ft-text-muted)",
                        }}
                      >
                        {y.returnPct == null
                          ? "—"
                          : `${y.returnPct.toFixed(2)}%`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

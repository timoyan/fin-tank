import type React from "react";
import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import type { getBookCapitalEventRows } from "@/shared/model/finance/portfolioBooks";
import { kindLabel } from "./portfolioCapitalStyles";

type CapitalRow = ReturnType<typeof getBookCapitalEventRows>[number];

type PortfolioCapitalEventLedgerProps = {
  rows: CapitalRow[];
  bookCcy: "TWD" | "USD";
  isMobile: boolean;
  labelForEvent: (ev: {
    member_user_id: string | null;
    participant_id: string | null;
  }) => string;
};

const kindBadgeStyle = (kind: string): React.CSSProperties => {
  if (kind === "withdraw") {
    return {
      background: "var(--ft-danger-soft)",
      border: "1px solid var(--ft-danger-border)",
      color: "var(--ft-danger-pale)",
    };
  }
  if (kind === "contribute") {
    return {
      background: "var(--ft-accent-soft)",
      border: "1px solid var(--ft-accent-border)",
      color: "var(--ft-accent-pale)",
    };
  }
  return {
    background: "var(--ft-wash-subtle)",
    border: "1px solid var(--ft-border-subtle)",
    color: "var(--ft-success)",
  };
};

export function PortfolioCapitalEventLedger({
  rows,
  bookCcy,
  isMobile,
  labelForEvent,
}: PortfolioCapitalEventLedgerProps) {
  const { t } = useTranslation("portfolioBooks");
  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        overflowX: isMobile ? "hidden" : "auto",
        overflowY: "auto",
        overscrollBehavior: "contain",
        WebkitOverflowScrolling: "touch",
        borderTop: "1px solid var(--ft-hover-wash)",
        paddingRight: 4,
        paddingBottom: isMobile
          ? "max(2.5rem, calc(env(safe-area-inset-bottom, 0px) + 1.5rem))"
          : undefined,
        boxSizing: "border-box",
      }}
    >
      {rows.length === 0 ? (
        <p
          style={{
            margin: "8px 0 0",
            fontSize: "0.8rem",
            color: "var(--ft-text-faint)",
          }}
        >
          {t("capital.noEntries")}
        </p>
      ) : isMobile ? (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            paddingTop: 8,
          }}
        >
          {rows.map((r) => {
            const isNegative = r.kind === "withdraw" || r.amount < 0;
            const isPositivePnl = r.amount > 0 && r.kind === "pnl";

            return (
              <div
                key={r.id}
                style={{
                  background: "var(--ft-glass-bg)",
                  borderRadius: 8,
                  border: "1px solid var(--ft-hover-wash)",
                  padding: "10px 12px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      flexWrap: "wrap",
                    }}
                  >
                    <span
                      style={{
                        fontWeight: 600,
                        fontSize: "0.85rem",
                        color: "var(--ft-text-secondary)",
                      }}
                    >
                      {r.date}
                    </span>
                    <span
                      style={{
                        fontSize: "0.7rem",
                        padding: "1px 6px",
                        borderRadius: 4,
                        background: "var(--ft-hover-wash)",
                        border: "1px solid var(--ft-border-subtle)",
                        color: "var(--ft-accent-pale)",
                        fontWeight: 600,
                      }}
                    >
                      {labelForEvent(r)}
                    </span>
                    <span
                      style={{
                        fontSize: "0.7rem",
                        padding: "1px 6px",
                        borderRadius: 4,
                        fontWeight: 600,
                        ...kindBadgeStyle(r.kind),
                      }}
                    >
                      {kindLabel(r.kind)}
                    </span>
                  </div>

                  <span
                    style={{
                      fontWeight: 700,
                      fontSize: "0.9rem",
                      color: isNegative
                        ? "var(--ft-danger-pale)"
                        : isPositivePnl
                          ? "var(--ft-success)"
                          : "var(--ft-text-secondary)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {r.kind === "withdraw"
                      ? formatMoney(
                          -Math.abs(r.amount),
                          r.currency || bookCcy,
                          {
                            signed: true,
                          },
                        )
                      : formatMoney(r.amount, r.currency || bookCcy, {
                          signed: r.kind === "pnl",
                        })}
                  </span>
                </div>

                {r.note ? (
                  <div
                    style={{
                      fontSize: "0.75rem",
                      color: "var(--ft-text-muted)",
                      lineHeight: 1.3,
                    }}
                  >
                    {r.note}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: "0.75rem",
            color: "var(--ft-text-dim)",
          }}
        >
          <thead
            style={{
              position: "sticky",
              top: 0,
              zIndex: 1,
              background: "var(--ft-surface)",
            }}
          >
            <tr style={{ textAlign: "left", color: "var(--ft-text-muted)" }}>
              <th style={{ padding: "4px 6px" }}>{t("capital.colDate")}</th>
              <th style={{ padding: "4px 6px" }}>{t("capital.colParty")}</th>
              <th style={{ padding: "4px 6px" }}>{t("capital.colType")}</th>
              <th style={{ padding: "4px 6px" }}>{t("capital.colAmount")}</th>
              <th style={{ padding: "4px 6px" }}>{t("capital.colNote")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.id}
                style={{ borderTop: "1px solid var(--ft-hover-wash)" }}
              >
                <td style={{ padding: "4px 6px", whiteSpace: "nowrap" }}>
                  {r.date}
                </td>
                <td style={{ padding: "4px 6px" }}>{labelForEvent(r)}</td>
                <td style={{ padding: "4px 6px" }}>{kindLabel(r.kind)}</td>
                <td
                  style={{
                    padding: "4px 6px",
                    color:
                      r.kind === "withdraw" || r.amount < 0
                        ? "var(--ft-danger-pale)"
                        : "var(--ft-text-secondary)",
                  }}
                >
                  {r.kind === "withdraw"
                    ? formatMoney(-Math.abs(r.amount), r.currency || bookCcy, {
                        signed: true,
                      })
                    : formatMoney(r.amount, r.currency || bookCcy, {
                        signed: r.kind === "pnl",
                      })}
                </td>
                <td style={{ padding: "4px 6px" }}>{r.note || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

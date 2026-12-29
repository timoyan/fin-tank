import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import type { PortfolioCapitalMonthByPartyResult } from "@/shared/model/finance/portfolioBooks";
import { sumPartyMonthPnl } from "../lib/sumPartyMonthPnl";

type Props = {
  partyMonthResult: PortfolioCapitalMonthByPartyResult;
  partyOptions: { key: string; label: string }[];
  bookCcy: "TWD" | "USD";
  isMobile: boolean;
};

function pnlColor(pnl: number): string {
  return pnl === 0
    ? "var(--ft-text-secondary)"
    : pnl < 0
      ? "var(--ft-danger-pale)"
      : "var(--ft-success-pale)";
}

export function PortfolioCapitalMonthlyStats({
  partyMonthResult,
  partyOptions,
  bookCcy,
  isMobile,
}: Props) {
  const { t } = useTranslation("portfolioBooks");
  const { partyKeys, rows } = partyMonthResult;

  const resolveLabel = (key: string) => {
    return partyOptions.find((o) => o.key === key)?.label || key;
  };

  const minWidth = 100 + 90 + partyKeys.length * 240;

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
      {partyKeys.length === 0 || rows.length === 0 ? (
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
            gap: 10,
            paddingTop: 8,
          }}
        >
          {rows.map((r) => {
            const totalPnl = sumPartyMonthPnl(r.parties, partyKeys);
            return (
              <div
                key={r.month}
                style={{
                  background: "var(--ft-glass-bg)",
                  borderRadius: 8,
                  border: "1px solid var(--ft-hover-wash)",
                  padding: "10px 12px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    borderBottom: "1px solid var(--ft-hover-wash)",
                    paddingBottom: 6,
                    gap: 8,
                  }}
                >
                  <span
                    style={{
                      fontWeight: 700,
                      fontSize: "0.85rem",
                      color: "var(--ft-accent-pale)",
                    }}
                  >
                    {r.month}
                  </span>
                  <span
                    data-testid={`month-pnl-total-header-${r.month}`}
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      gap: 6,
                      fontVariantNumeric: "tabular-nums",
                      fontSize: "0.75rem",
                    }}
                  >
                    <span style={{ color: "var(--ft-text-muted)" }}>
                      {t("capital.monthPnlTotal")}
                    </span>
                    <span
                      style={{
                        fontWeight: 700,
                        color: pnlColor(totalPnl),
                      }}
                    >
                      {totalPnl === 0
                        ? formatMoney(0, bookCcy)
                        : formatMoney(totalPnl, bookCcy, { signed: true })}
                    </span>
                  </span>
                </div>

                <div
                  style={{ display: "flex", flexDirection: "column", gap: 6 }}
                >
                  {partyKeys.map((k) => {
                    const p = r.parties.get(k);
                    const pnl = p?.pnl ?? 0;
                    const netCw = p?.netCw ?? 0;
                    const eq = p?.equity;
                    const label = resolveLabel(k);

                    return (
                      <div
                        key={k}
                        style={{
                          background: "var(--ft-surface)",
                          borderRadius: 6,
                          padding: "8px 10px",
                          border: "1px solid var(--ft-hover-wash)",
                          display: "flex",
                          flexDirection: "column",
                          gap: 4,
                          fontSize: "0.75rem",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <span
                            style={{
                              fontWeight: 600,
                              color: "var(--ft-text)",
                            }}
                          >
                            {label}
                          </span>
                          <span style={{ fontVariantNumeric: "tabular-nums" }}>
                            <span
                              style={{
                                color: "var(--ft-text-muted)",
                                fontSize: "0.7rem",
                                marginRight: 4,
                              }}
                            >
                              {t("capital.partyEquityShort")}
                            </span>
                            <strong style={{ color: "var(--ft-accent-text)" }}>
                              {eq === undefined
                                ? "—"
                                : formatMoney(eq, bookCcy)}
                            </strong>
                          </span>
                        </div>

                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          <div>
                            <span
                              style={{
                                color: "var(--ft-text-muted)",
                                marginRight: 4,
                              }}
                            >
                              {t("capital.partyPnlShort")}
                            </span>
                            <span
                              style={{
                                fontWeight: 600,
                                color: pnlColor(pnl),
                              }}
                            >
                              {pnl === 0
                                ? formatMoney(0, bookCcy)
                                : formatMoney(pnl, bookCcy, { signed: true })}
                            </span>
                          </div>

                          <div>
                            <span
                              style={{
                                color: "var(--ft-text-muted)",
                                marginRight: 4,
                              }}
                            >
                              {t("capital.partyNetCwShort")}
                            </span>
                            <span
                              style={{
                                color:
                                  netCw === 0
                                    ? "var(--ft-text-secondary)"
                                    : netCw < 0
                                      ? "var(--ft-danger-pale)"
                                      : "var(--ft-text-secondary)",
                              }}
                            >
                              {netCw === 0
                                ? formatMoney(0, bookCcy)
                                : formatMoney(netCw, bookCcy, {
                                    signed: true,
                                  })}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <table
          style={{
            width: "100%",
            minWidth: `${minWidth}px`,
            borderCollapse: "collapse",
            fontSize: "0.75rem",
            color: "var(--ft-text-dim)",
            fontVariantNumeric: "tabular-nums",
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
            <tr style={{ color: "var(--ft-text-muted)" }}>
              <th
                style={{
                  textAlign: "left",
                  padding: "4px 6px 4px 0",
                  fontWeight: 500,
                }}
              >
                {t("capital.colMonth")}
              </th>
              <th
                style={{
                  textAlign: "right",
                  padding: "4px 6px",
                  fontWeight: 500,
                  whiteSpace: "nowrap",
                }}
              >
                {t("capital.monthPnlTotal")}
              </th>
              {partyKeys.map((k) => (
                <th
                  key={`pnl-${k}`}
                  title={t("capital.partyPnl", { label: resolveLabel(k) })}
                  style={{
                    textAlign: "right",
                    padding: "4px 6px",
                    fontWeight: 500,
                  }}
                >
                  <div
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      maxWidth: "80px",
                      marginLeft: "auto",
                    }}
                  >
                    {t("capital.partyPnl", { label: resolveLabel(k) })}
                  </div>
                </th>
              ))}
              {partyKeys.map((k) => (
                <th
                  key={`netcw-${k}`}
                  title={t("capital.partyNetCw", { label: resolveLabel(k) })}
                  style={{
                    textAlign: "right",
                    padding: "4px 6px",
                    fontWeight: 500,
                  }}
                >
                  <div
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      maxWidth: "80px",
                      marginLeft: "auto",
                    }}
                  >
                    {t("capital.partyNetCw", { label: resolveLabel(k) })}
                  </div>
                </th>
              ))}
              {partyKeys.map((k, i) => (
                <th
                  key={`eq-${k}`}
                  title={t("capital.partyEquity", { label: resolveLabel(k) })}
                  style={{
                    textAlign: "right",
                    padding:
                      i === partyKeys.length - 1 ? "4px 0 4px 6px" : "4px 6px",
                    fontWeight: 500,
                  }}
                >
                  <div
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      maxWidth: "80px",
                      marginLeft: "auto",
                    }}
                  >
                    {t("capital.partyEquity", { label: resolveLabel(k) })}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const totalPnl = sumPartyMonthPnl(r.parties, partyKeys);
              return (
                <tr
                  key={r.month}
                  style={{ borderTop: "1px solid var(--ft-hover-wash)" }}
                >
                  <td
                    style={{
                      textAlign: "left",
                      padding: "4px 6px 4px 0",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {r.month}
                  </td>
                  <td
                    data-testid={`month-pnl-total-${r.month}`}
                    style={{
                      textAlign: "right",
                      padding: "4px 6px",
                      fontWeight: 600,
                      color: pnlColor(totalPnl),
                    }}
                  >
                    {totalPnl === 0
                      ? formatMoney(0, bookCcy)
                      : formatMoney(totalPnl, bookCcy, { signed: true })}
                  </td>
                  {partyKeys.map((k) => {
                    const p = r.parties.get(k);
                    const pnl = p?.pnl;
                    return (
                      <td
                        key={`pnl-${k}`}
                        style={{
                          textAlign: "right",
                          padding: "4px 6px",
                          color:
                            pnl === undefined || pnl === 0
                              ? "var(--ft-text-secondary)"
                              : pnl < 0
                                ? "var(--ft-danger-pale)"
                                : "var(--ft-success-pale)",
                        }}
                      >
                        {pnl === undefined
                          ? "—"
                          : formatMoney(pnl, bookCcy, { signed: true })}
                      </td>
                    );
                  })}
                  {partyKeys.map((k) => {
                    const p = r.parties.get(k);
                    const netCw = p?.netCw;
                    return (
                      <td
                        key={`netcw-${k}`}
                        style={{
                          textAlign: "right",
                          padding: "4px 6px",
                          color:
                            netCw === undefined || netCw === 0
                              ? "var(--ft-text-secondary)"
                              : netCw < 0
                                ? "var(--ft-danger-pale)"
                                : "var(--ft-text-secondary)",
                        }}
                      >
                        {netCw === undefined
                          ? "—"
                          : formatMoney(netCw, bookCcy, { signed: true })}
                      </td>
                    );
                  })}
                  {partyKeys.map((k, i) => {
                    const p = r.parties.get(k);
                    const eq = p?.equity;
                    return (
                      <td
                        key={`eq-${k}`}
                        style={{
                          textAlign: "right",
                          padding:
                            i === partyKeys.length - 1
                              ? "4px 0 4px 6px"
                              : "4px 6px",
                        }}
                      >
                        {eq === undefined ? "—" : formatMoney(eq, bookCcy)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

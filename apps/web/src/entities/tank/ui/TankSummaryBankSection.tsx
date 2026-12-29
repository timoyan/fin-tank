import { CreditCard, History } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { shouldShowBalanceSummary } from "@/shared/model/finance/fundingKinds";
import type {
  BankSectionView,
  OtherSectionView,
} from "@/shared/model/finance/fundingSections";
import type { FundingLocation } from "@/shared/model/finance/types";
import { TankMetaRow } from "./TankMetaRow";
import { balanceColor, displayMoney } from "./tankSummaryHelpers";

type TankSummaryFundingSectionsProps = {
  bankSections: BankSectionView[];
  other: OtherSectionView | null;
  amountsVisible: boolean;
  showZeroBalances: boolean;
  getTwdBalance: (loc: FundingLocation) => number;
  onTankClick?: (loc: FundingLocation) => void;
  onPayBill?: (bankId: string) => void;
  onViewHistory?: (bankId: string) => void;
  recentBillPayments?: Record<
    string,
    { bill_year_month: string; amount: number }
  >;
};

function sectionHeading(title: string, accent: string) {
  return (
    <h3
      style={{
        fontSize: "0.9rem",
        color: accent,
        margin: 0,
        fontWeight: 600,
      }}
    >
      {title}
    </h3>
  );
}

function CardShell({
  onClick,
  style,
  children,
}: {
  onClick?: () => void;
  style: CSSProperties;
  children: ReactNode;
}) {
  const shell: CSSProperties = {
    display: "flex",
    flexDirection: "column",
    justifyContent: "flex-start",
    alignSelf: "stretch",
  };
  return onClick ? (
    <button
      type="button"
      className="glass-panel-light"
      onClick={onClick}
      style={{
        ...shell,
        width: "100%",
        textAlign: "left",
        font: "inherit",
        color: "inherit",
        margin: 0,
        ...style,
      }}
    >
      {children}
    </button>
  ) : (
    <div className="glass-panel-light" style={{ ...shell, ...style }}>
      {children}
    </div>
  );
}

function FundingRow({
  loc,
  amountsVisible,
  getTwdBalance,
  onClick,
}: {
  loc: FundingLocation;
  amountsVisible: boolean;
  getTwdBalance: (loc: FundingLocation) => number;
  onClick?: () => void;
}) {
  const { t } = useTranslation("tanks");
  const showBal = shouldShowBalanceSummary(loc);
  const pad = "0.45rem 0.7rem";
  const typeLabel =
    loc.kind === "bank_account"
      ? t("bankSection.kindAccount")
      : loc.kind === "credit_card"
        ? t("bankSection.kindCard")
        : null;

  const nameBlock = (
    <span
      style={{
        display: "inline-flex",
        alignItems: "baseline",
        gap: "0.4rem",
        maxWidth: "100%",
      }}
    >
      <span
        style={{
          fontWeight: 500,
          fontSize: "0.8rem",
          color: "var(--ft-text-secondary)",
        }}
      >
        {loc.name}
      </span>
      {typeLabel ? (
        <span
          style={{
            flexShrink: 0,
            fontSize: "0.68rem",
            fontWeight: 600,
            color: "var(--ft-text-muted)",
          }}
        >
          {typeLabel}
        </span>
      ) : null}
    </span>
  );

  if (!showBal) {
    return (
      <CardShell
        onClick={onClick}
        style={{
          padding: pad,
          borderRadius: "8px",
          cursor: onClick ? "pointer" : "default",
          width: "fit-content",
          maxWidth: "100%",
          flexShrink: 0,
        }}
      >
        {nameBlock}
        <TankMetaRow tank={loc} muted amountsVisible={amountsVisible} />
      </CardShell>
    );
  }

  const isZero = loc.balance === 0;
  return (
    <CardShell
      onClick={onClick}
      style={{
        padding: "0.5rem 0.75rem",
        borderRadius: "8px",
        opacity: isZero ? 0.72 : 1,
        cursor: onClick ? "pointer" : "default",
        width: "fit-content",
        maxWidth: "100%",
        flexShrink: 0,
      }}
    >
      <span
        style={{
          display: "inline-flex",
          alignItems: "baseline",
          gap: "0.4rem",
          maxWidth: "100%",
        }}
      >
        <span
          style={{
            fontWeight: 500,
            fontSize: "0.85rem",
            color: isZero ? "var(--ft-text-muted)" : "var(--ft-text-secondary)",
          }}
        >
          {loc.name}
        </span>
        {typeLabel ? (
          <span
            style={{
              flexShrink: 0,
              fontSize: "0.68rem",
              fontWeight: 600,
              color: "var(--ft-text-muted)",
            }}
          >
            {typeLabel}
          </span>
        ) : null}
      </span>
      <TankMetaRow tank={loc} muted={isZero} amountsVisible={amountsVisible} />
      <span
        style={{
          display: "block",
          marginTop: "0.45rem",
          fontWeight: "bold",
          fontSize: "0.9rem",
          color: amountsVisible
            ? balanceColor(loc.balance)
            : "var(--ft-text-muted)",
          fontVariantNumeric: "tabular-nums",
          lineHeight: 1.2,
        }}
      >
        {displayMoney(amountsVisible, loc.balance, loc.currency)}
      </span>
      {!isZero && getTwdBalance(loc) !== loc.balance ? (
        <span
          style={{
            display: "block",
            fontSize: "0.65rem",
            color: "var(--ft-text-faint)",
            marginTop: 2,
          }}
        >
          ≈ {displayMoney(amountsVisible, getTwdBalance(loc), "TWD")}
        </span>
      ) : null}
    </CardShell>
  );
}

function filterVisible(
  locations: FundingLocation[],
  showZeroBalances: boolean,
): FundingLocation[] {
  return locations.filter(
    (l) => !shouldShowBalanceSummary(l) || showZeroBalances || l.balance !== 0,
  );
}

export function TankSummaryBankSection({
  bankSections,
  other,
  amountsVisible,
  showZeroBalances,
  getTwdBalance,
  onTankClick,
  onPayBill,
  onViewHistory,
  recentBillPayments = {},
}: TankSummaryFundingSectionsProps) {
  const { t } = useTranslation("tanks");
  const grid = {
    display: "flex" as const,
    flexWrap: "wrap" as const,
    alignItems: "stretch" as const,
    gap: "0.5rem",
  };

  return (
    <>
      {bankSections.map((section) => {
        const visible = filterVisible(section.locations, showZeroBalances);
        return (
          <div
            key={section.bank.id}
            className="glass-panel-light"
            style={{
              padding: "0.75rem",
              borderRadius: "10px",
              background: "var(--ft-glass-bg)",
              marginBottom: "0.75rem",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "0.55rem",
                gap: "0.5rem",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  gap: "0.5rem",
                }}
              >
                {sectionHeading(section.bank.name, "var(--ft-accent)")}
                {section.bank.typical_statement_day ? (
                  <span
                    style={{
                      fontSize: "0.72rem",
                      color: "var(--ft-text-faint)",
                    }}
                  >
                    {t("bankSection.statementDay", {
                      day: section.bank.typical_statement_day,
                    })}
                  </span>
                ) : null}
                {recentBillPayments[section.bank.id] ? (
                  <span
                    style={{
                      fontSize: "0.72rem",
                      color: "var(--ft-text-faint)",
                    }}
                  >
                    {t("bankSection.recentPayment", {
                      month:
                        recentBillPayments[section.bank.id].bill_year_month,
                      amount: displayMoney(
                        amountsVisible,
                        recentBillPayments[section.bank.id].amount,
                        "TWD",
                      ),
                    })}
                  </span>
                ) : null}
              </div>
              <div
                style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}
              >
                {onPayBill || onViewHistory ? (
                  <div style={{ display: "flex", gap: "0.25rem" }}>
                    {onPayBill ? (
                      <button
                        type="button"
                        className="ft-btn ft-btn--ghost ft-tank-touch"
                        style={{
                          padding: "0 0.25rem",
                        }}
                        title={t("bankSection.payBill")}
                        aria-label={t("bankSection.payBill")}
                        onClick={() => onPayBill(section.bank.id)}
                      >
                        <CreditCard size={14} color="var(--ft-accent-text)" />
                      </button>
                    ) : null}
                    {onViewHistory ? (
                      <button
                        type="button"
                        className="ft-btn ft-btn--ghost ft-tank-touch"
                        style={{
                          padding: "0 0.25rem",
                        }}
                        title={t("bankSection.paymentHistory")}
                        aria-label={t("bankSection.paymentHistory")}
                        onClick={() => onViewHistory(section.bank.id)}
                      >
                        <History size={14} color="var(--ft-text-muted)" />
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
            {section.isEmpty || visible.length === 0 ? (
              <p
                style={{
                  margin: 0,
                  fontSize: "0.8rem",
                  color: "var(--ft-text-faint)",
                }}
              >
                {section.isEmpty
                  ? t("bankSection.noAccounts")
                  : t("bankSection.allZeroHidden")}
              </p>
            ) : (
              <div style={grid}>
                {visible.map((loc) => (
                  <FundingRow
                    key={loc.id}
                    loc={loc}
                    amountsVisible={amountsVisible}
                    getTwdBalance={getTwdBalance}
                    onClick={() => onTankClick?.(loc)}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}

      {other ? (
        <div
          className="glass-panel-light"
          style={{
            padding: "0.75rem",
            borderRadius: "10px",
            background: "var(--ft-glass-bg)",
            marginBottom: "0.75rem",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              marginBottom: "0.55rem",
              gap: "0.5rem",
            }}
          >
            {sectionHeading(t("bankSection.other"), "var(--ft-accent)")}
          </div>
          <div style={grid}>
            {filterVisible(other.locations, showZeroBalances).map((loc) => (
              <FundingRow
                key={loc.id}
                loc={loc}
                amountsVisible={amountsVisible}
                getTwdBalance={getTwdBalance}
                onClick={() => onTankClick?.(loc)}
              />
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}

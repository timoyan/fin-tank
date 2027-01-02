import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatNumber } from "@/shared/i18n";
import type { RetirementExternalAsset } from "@/shared/model/finance/types";
import { ft } from "@/shared/ui/tokens";
import type { ResolvedAssetPool } from "../lib/assetPool";
import type { LoanCashflowSchedule } from "../lib/loanCashflow";
import { ExternalAssetForm } from "./ExternalAssetForm";
import {
  retirementCardTitleStyle,
  retirementCheckboxStyle,
  retirementDeleteBtnStyle,
  retirementHintStyle,
  retirementPrimaryBtnStyle,
  retirementRowActionBtnStyle,
  retirementSectionStyle,
  retirementSubCardStyle,
  tabularNumStyle,
} from "./retirementUiStyles";

export interface AssetPoolSectionProps {
  assetPool: ResolvedAssetPool;
  loanSchedule: LoanCashflowSchedule;
  onToggleLinked: (
    field: "linked_funding_ids" | "linked_instrument_ids" | "linked_book_ids",
    id: string,
  ) => void;
  onSaveExternalAsset: (
    asset: Omit<RetirementExternalAsset, "updated_at">,
  ) => void;
  onDeleteExternalAsset: (id: string) => void;
}

function fmtTwd(n: number): string {
  return `NT$ ${formatNumber(Math.round(n))}`;
}

export function AssetPoolSection({
  assetPool,
  loanSchedule,
  onToggleLinked,
  onSaveExternalAsset,
  onDeleteExternalAsset,
}: AssetPoolSectionProps) {
  const { t } = useTranslation("retirement");
  const [formOpen, setFormOpen] = useState(false);
  const [editingAsset, setEditingAsset] =
    useState<RetirementExternalAsset | null>(null);

  return (
    <div style={{ display: "grid", gap: "18px" }}>
      {assetPool.missingRateCurrencies.length > 0 && (
        <div
          role="status"
          style={{
            padding: "12px 16px",
            borderRadius: ft.radiusMd,
            background: ft.surfaceRaised,
            border: `1px solid ${ft.borderMuted}`,
            color: ft.warningText,
            fontSize: "0.8125rem",
            lineHeight: 1.5,
          }}
        >
          {t("assetPool.missingRatesWarning", {
            currencies: assetPool.missingRateCurrencies.join(", "),
          })}
        </div>
      )}

      {/* System linked assets */}
      <section
        className="glass-panel"
        aria-label={t("assetPool.linkedAria")}
        style={retirementSectionStyle}
      >
        <div>
          <h3 style={retirementCardTitleStyle}>{t("assetPool.linkedTitle")}</h3>
          <p style={retirementHintStyle}>{t("assetPool.linkedHint")}</p>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: "14px",
          }}
        >
          {/* Tanks */}
          <div
            className="glass-panel-light"
            style={{ ...retirementSubCardStyle, alignContent: "start" }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                fontWeight: 700,
                fontSize: "0.9rem",
                color: ft.text,
              }}
            >
              <span>{t("assetPool.tanksTitle")}</span>
              <span style={{ ...tabularNumStyle, color: ft.accentText }}>
                {fmtTwd(assetPool.selectedTanksTwd)}
              </span>
            </div>
            {assetPool.tanks.length === 0 ? (
              <div style={retirementHintStyle}>{t("assetPool.noTanks")}</div>
            ) : (
              assetPool.tanks.map((tank) => (
                <label
                  key={tank.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    minHeight: 28,
                    fontSize: "0.875rem",
                    color: ft.text,
                    cursor: "pointer",
                  }}
                >
                  <span
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      minWidth: 0,
                    }}
                  >
                    <input
                      type="checkbox"
                      style={retirementCheckboxStyle}
                      checked={tank.selected}
                      onChange={() =>
                        onToggleLinked("linked_funding_ids", tank.id)
                      }
                    />
                    <span>
                      {tank.bankName
                        ? `${tank.bankName} · ${tank.name}`
                        : tank.name}
                      {tank.currency !== "TWD" ? ` (${tank.currency})` : ""}
                    </span>
                  </span>
                  <span
                    style={{
                      ...tabularNumStyle,
                      flexShrink: 0,
                      color:
                        tank.balanceTwd < 0 ? ft.dangerText : ft.textSecondary,
                    }}
                  >
                    {fmtTwd(tank.balanceTwd)}
                  </span>
                </label>
              ))
            )}
          </div>

          {/* Personal Instruments */}
          <div
            className="glass-panel-light"
            style={{ ...retirementSubCardStyle, alignContent: "start" }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                fontWeight: 700,
                fontSize: "0.9rem",
                color: ft.text,
              }}
            >
              <span>{t("assetPool.instrumentsTitle")}</span>
              <span style={{ ...tabularNumStyle, color: ft.accentText }}>
                {fmtTwd(assetPool.selectedInstrumentsTwd)}
              </span>
            </div>
            {assetPool.instruments.length === 0 ? (
              <div style={retirementHintStyle}>
                {t("assetPool.noInstruments")}
              </div>
            ) : (
              assetPool.instruments.map((inst) => (
                <label
                  key={inst.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    minHeight: 28,
                    fontSize: "0.875rem",
                    color: ft.text,
                    cursor: "pointer",
                  }}
                >
                  <span
                    style={{ display: "flex", alignItems: "center", gap: 8 }}
                  >
                    <input
                      type="checkbox"
                      style={retirementCheckboxStyle}
                      checked={inst.selected}
                      onChange={() =>
                        onToggleLinked("linked_instrument_ids", inst.id)
                      }
                    />
                    <span>
                      {inst.symbol} {inst.name}
                    </span>
                  </span>
                  <span style={{ ...tabularNumStyle, color: ft.textSecondary }}>
                    {fmtTwd(inst.marketValueTwd)}
                  </span>
                </label>
              ))
            )}
          </div>

          {/* Shared Books */}
          <div
            className="glass-panel-light"
            style={{ ...retirementSubCardStyle, alignContent: "start" }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                fontWeight: 700,
                fontSize: "0.9rem",
                color: ft.text,
              }}
            >
              <span>{t("assetPool.sharedBooksTitle")}</span>
              <span style={{ ...tabularNumStyle, color: ft.accentText }}>
                {fmtTwd(assetPool.selectedBooksTwd)}
              </span>
            </div>
            {assetPool.sharedBooks.length === 0 ? (
              <div style={retirementHintStyle}>
                {t("assetPool.noSharedBooks")}
              </div>
            ) : (
              assetPool.sharedBooks.map((book) => (
                <label
                  key={book.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    minHeight: 28,
                    fontSize: "0.875rem",
                    color: ft.text,
                    cursor: "pointer",
                  }}
                >
                  <span
                    style={{ display: "flex", alignItems: "center", gap: 8 }}
                  >
                    <input
                      type="checkbox"
                      style={retirementCheckboxStyle}
                      checked={book.selected}
                      onChange={() =>
                        onToggleLinked("linked_book_ids", book.id)
                      }
                    />
                    <span>
                      {book.name} ({book.currency})
                    </span>
                  </span>
                  <span style={{ ...tabularNumStyle, color: ft.textSecondary }}>
                    {fmtTwd(book.equityTwd)}
                  </span>
                </label>
              ))
            )}
          </div>
        </div>
      </section>

      {/* External Retirement Assets */}
      <section
        className="glass-panel"
        aria-label={t("assetPool.externalAria")}
        style={retirementSectionStyle}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div>
            <h3 style={{ ...retirementCardTitleStyle, ...tabularNumStyle }}>
              {t("assetPool.externalTitle", {
                total: fmtTwd(assetPool.externalAssetsTwd),
              })}
            </h3>
            <p style={retirementHintStyle}>{t("assetPool.externalHint")}</p>
            <p style={retirementHintStyle}>{t("glossary.externalVsEvent")}</p>
          </div>
          {!formOpen && (
            <button
              type="button"
              className="ft-btn"
              style={retirementPrimaryBtnStyle}
              onClick={() => {
                setEditingAsset(null);
                setFormOpen(true);
              }}
            >
              {t("assetPool.addExternal")}
            </button>
          )}
        </div>

        {formOpen && (
          <ExternalAssetForm
            initial={editingAsset}
            onSubmit={(asset) => {
              onSaveExternalAsset(asset);
              setFormOpen(false);
              setEditingAsset(null);
            }}
            onCancel={() => {
              setFormOpen(false);
              setEditingAsset(null);
            }}
          />
        )}

        {assetPool.externalAssets.length === 0 ? (
          <div style={retirementHintStyle}>{t("assetPool.noExternal")}</div>
        ) : (
          <div style={{ display: "grid", gap: "10px" }}>
            {assetPool.externalAssets.map((asset) => (
              <div
                key={asset.id}
                className="glass-panel-light"
                style={{
                  padding: "12px 16px",
                  borderRadius: ft.radiusMd,
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "10px",
                }}
              >
                <div>
                  <div
                    style={{
                      fontWeight: 600,
                      fontSize: "0.9rem",
                      color: ft.text,
                    }}
                  >
                    {asset.name}{" "}
                    <span
                      style={{
                        fontSize: "0.8125rem",
                        fontWeight: 400,
                        color: ft.textMuted,
                      }}
                    >
                      ·{" "}
                      {t(`assetPool.categories.${asset.category}`, {
                        defaultValue: asset.category,
                      })}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: "0.8125rem",
                      color: ft.textMuted,
                      marginTop: "2px",
                    }}
                  >
                    {t("assetPool.expectedReturn", {
                      rate: asset.expected_return_pct,
                    })}
                    {asset.note ? ` | ${asset.note}` : ""}
                  </div>
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  <strong
                    style={{
                      ...tabularNumStyle,
                      fontSize: "0.95rem",
                      color: ft.accentText,
                      marginRight: "4px",
                    }}
                  >
                    {fmtTwd(asset.current_value_twd)}
                  </strong>
                  <button
                    type="button"
                    className="ft-btn ft-btn--ghost"
                    style={retirementRowActionBtnStyle}
                    onClick={() => {
                      setEditingAsset(asset);
                      setFormOpen(true);
                    }}
                  >
                    {t("assetPool.edit")}
                  </button>
                  <button
                    type="button"
                    className="ft-btn ft-btn--ghost"
                    style={retirementDeleteBtnStyle}
                    onClick={() => onDeleteExternalAsset(asset.id)}
                  >
                    {t("assetPool.delete")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Loans cashflow integration read-only summary */}
      <section
        className="glass-panel"
        aria-label={t("assetPool.loansAria")}
        style={retirementSectionStyle}
      >
        <div>
          <h3 style={retirementCardTitleStyle}>{t("assetPool.loansTitle")}</h3>
          <p style={retirementHintStyle}>{t("assetPool.loansHint")}</p>
        </div>

        {loanSchedule.includedLoans.length === 0 ? (
          <div style={retirementHintStyle}>{t("assetPool.noLoans")}</div>
        ) : (
          <div style={{ display: "grid", gap: "8px" }}>
            {loanSchedule.includedLoans.map((l) => (
              <div
                key={l.id}
                className="glass-panel-light"
                style={{
                  padding: "10px 14px",
                  borderRadius: ft.radiusMd,
                  display: "flex",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "10px",
                  fontSize: "0.875rem",
                  color: ft.text,
                }}
              >
                <span>
                  <strong>{l.name}</strong> · {t("assetPool.monthlyPayment")}{" "}
                  <span style={tabularNumStyle}>
                    {fmtTwd(l.monthlyPaymentTwd)}
                  </span>
                </span>
                <span style={{ ...tabularNumStyle, color: ft.success }}>
                  {t("assetPool.payoffRelease", {
                    ym: `${l.payoffYear}-${String(l.payoffMonth).padStart(2, "0")}`,
                    age: l.payoffAge,
                  })}
                </span>
              </div>
            ))}
          </div>
        )}

        {loanSchedule.skippedLoans.length > 0 && (
          <div style={{ fontSize: "0.8125rem", color: ft.textMuted }}>
            {t("assetPool.skippedPrefix")}
            {loanSchedule.skippedLoans
              .map((s) => `${s.name} (${s.reason})`)
              .join("; ")}
          </div>
        )}
      </section>
    </div>
  );
}

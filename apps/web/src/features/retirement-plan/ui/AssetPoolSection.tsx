import { useState } from "react";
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
  return `NT$ ${Math.round(n).toLocaleString("zh-TW")}`;
}

const CATEGORY_LABEL: Record<string, string> = {
  insurance: "儲蓄險／年金險",
  pension_account: "外部專戶",
  other: "其他準備",
};

/**
 * Combines selectable existing personal tanks, personal instruments, signed-in
 * shared book equity, standalone external retirement assets, and active loan
 * cashflow-release inspection.
 */
export function AssetPoolSection({
  assetPool,
  loanSchedule,
  onToggleLinked,
  onSaveExternalAsset,
  onDeleteExternalAsset,
}: AssetPoolSectionProps) {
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
          部分圈選外幣資產缺少匯率設定（
          {assetPool.missingRateCurrencies.join("、")}
          ），系統暫以安全預設匯率換算約當台幣，請至「匯率表」確認匯率以提升精準度。
        </div>
      )}

      {/* System linked assets */}
      <section
        className="glass-panel"
        aria-label="系統資產圈選"
        style={retirementSectionStyle}
      >
        <div>
          <h3 style={retirementCardTitleStyle}>圈選既有系統資產納入退休池</h3>
          <p style={retirementHintStyle}>
            僅納入勾選的水箱、個人投資持倉與您在共享投資簿中的個人權益持分（自動依匯率換算約當台幣），未勾選之緊急預備金或日常周轉戶不計入。
          </p>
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
              <span>個人水箱</span>
              <span style={{ ...tabularNumStyle, color: ft.accentText }}>
                {fmtTwd(assetPool.selectedTanksTwd)}
              </span>
            </div>
            {assetPool.tanks.length === 0 ? (
              <div style={retirementHintStyle}>尚無水箱紀錄</div>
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
                    style={{ display: "flex", alignItems: "center", gap: 8 }}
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
                      {tank.name}
                      {tank.currency !== "TWD" ? ` (${tank.currency})` : ""}
                    </span>
                  </span>
                  <span
                    style={{
                      ...tabularNumStyle,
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
              <span>個人投資持倉</span>
              <span style={{ ...tabularNumStyle, color: ft.accentText }}>
                {fmtTwd(assetPool.selectedInstrumentsTwd)}
              </span>
            </div>
            {assetPool.instruments.length === 0 ? (
              <div style={retirementHintStyle}>尚無有效持倉標的</div>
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
              <span>共享持倉（本人持分）</span>
              <span style={{ ...tabularNumStyle, color: ft.accentText }}>
                {fmtTwd(assetPool.selectedBooksTwd)}
              </span>
            </div>
            {assetPool.sharedBooks.length === 0 ? (
              <div style={retirementHintStyle}>尚無進行中的共享投資簿持分</div>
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
        aria-label="外部退休資產清單"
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
              外部退休資產（{fmtTwd(assetPool.externalAssetsTwd)}）
            </h3>
            <p style={retirementHintStyle}>
              儲蓄險、年金險或境外專戶皆獨立記錄於此，不影響首頁與個人總覽的「個人淨值」與水箱餘額。
            </p>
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
              ＋ 新增外部資產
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
          <div style={retirementHintStyle}>尚無外部退休資產紀錄。</div>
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
                      · {CATEGORY_LABEL[asset.category] ?? asset.category}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: "0.8125rem",
                      color: ft.textMuted,
                      marginTop: "2px",
                    }}
                  >
                    預估年化 {asset.expected_return_pct}%
                    {asset.note ? ` ｜ ${asset.note}` : ""}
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
                    編輯
                  </button>
                  <button
                    type="button"
                    className="ft-btn ft-btn--ghost"
                    style={retirementDeleteBtnStyle}
                    onClick={() => onDeleteExternalAsset(asset.id)}
                  >
                    刪除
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
        aria-label="個人貸款現金流整合"
        style={retirementSectionStyle}
      >
        <div>
          <h3 style={retirementCardTitleStyle}>現有貸款還清與現金流釋放</h3>
          <p style={retirementHintStyle}>
            不直接從起始資產扣除貸款本金，改為在還清年前依月付計入年度現金流出，還清後自動歸零釋放現金流。
          </p>
        </div>

        {loanSchedule.includedLoans.length === 0 ? (
          <div style={retirementHintStyle}>
            目前無進行中的個人貸款需要計入未來支出。
          </div>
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
                  <strong>{l.name}</strong> · 月付{" "}
                  <span style={tabularNumStyle}>
                    {fmtTwd(l.monthlyPaymentTwd)}
                  </span>
                </span>
                <span style={{ ...tabularNumStyle, color: ft.success }}>
                  預計 {l.payoffYear}-{String(l.payoffMonth).padStart(2, "0")}（
                  {l.payoffAge} 歲）還清釋放
                </span>
              </div>
            ))}
          </div>
        )}

        {loanSchedule.skippedLoans.length > 0 && (
          <div style={{ fontSize: "0.8125rem", color: ft.textMuted }}>
            略過項目：
            {loanSchedule.skippedLoans
              .map((s) => `${s.name}（${s.reason}）`)
              .join("；")}
          </div>
        )}
      </section>
    </div>
  );
}

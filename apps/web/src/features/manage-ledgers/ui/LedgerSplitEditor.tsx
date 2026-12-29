import type React from "react";
import { useTranslation } from "react-i18next";
import type { LedgerParty } from "@/shared/ledger/ledgerMembership";
import { formatMoney } from "@/shared/lib/formatMoney";
import {
  evenSplitAmounts,
  sumSplitAmounts,
} from "@/shared/model/finance/ledgerSplits";
import type { LedgerMoneySplit } from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";

export type SplitRowDraft = {
  rowKey: string;
  user_id: string;
  amount: string;
};

function newRowKey(): string {
  return `split-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function emptySplitRow(userId = ""): SplitRowDraft {
  return { rowKey: newRowKey(), user_id: userId, amount: "" };
}

export function draftsFromSplits(splits: LedgerMoneySplit[]): SplitRowDraft[] {
  if (!splits.length) return [emptySplitRow()];
  return splits.map((s) => ({
    rowKey: newRowKey(),
    user_id: s.user_id,
    amount: String(s.amount_twd),
  }));
}

export function draftsToSplits(drafts: SplitRowDraft[]): LedgerMoneySplit[] {
  const byUser = new Map<string, number>();
  for (const d of drafts) {
    if (!d.user_id) continue;
    const n = Math.abs(Number.parseFloat(d.amount) || 0);
    if (n <= 0) continue;
    byUser.set(
      d.user_id,
      Math.round(((byUser.get(d.user_id) || 0) + n) * 100) / 100,
    );
  }
  return Array.from(byUser.entries()).map(([user_id, amount_twd]) => ({
    user_id,
    amount_twd,
  }));
}

type Props = {
  title: string;
  helper: string;
  rows: SplitRowDraft[];
  onChange: (rows: SplitRowDraft[]) => void;
  parties: LedgerParty[];
  currentUserId?: string | null;
  cost: number;
  soloLabel?: string;
  /** Show「快速平分」（全員入列＋均分）— pay_splits / cost_shares */
  showQuickEvenSplit?: boolean;
  /** Show「分攤複製自實付」 inside this block (cost_shares) */
  onCopyFromPay?: () => void;
};

export default function LedgerSplitEditor({
  title,
  helper,
  rows,
  onChange,
  parties,
  currentUserId,
  cost,
  soloLabel,
  showQuickEvenSplit = false,
  onCopyFromPay,
}: Props) {
  const { t } = useTranslation("share");
  const sum = sumSplitAmounts(draftsToSplits(rows));
  const ok =
    Math.abs(sum - cost) <= 0.01 && cost > 0 && draftsToSplits(rows).length > 0;
  const options = parties.map((p) => ({
    value: p.id,
    label: `${p.label}${p.id === currentUserId ? t("splitEditor.youSuffix") : ""}${
      p.kind === "participant" ? t("splitEditor.guestSuffix") : ""
    }`,
  }));

  const setRow = (rowKey: string, patch: Partial<SplitRowDraft>) => {
    onChange(rows.map((r) => (r.rowKey === rowKey ? { ...r, ...patch } : r)));
  };

  const addRow = () => {
    const used = new Set(rows.map((r) => r.user_id).filter(Boolean));
    const next = parties.find((p) => !used.has(p.id));
    onChange([...rows, emptySplitRow(next?.id || "")]);
  };

  const removeRow = (rowKey: string) => {
    if (rows.length <= 1) {
      onChange([emptySplitRow(currentUserId || "")]);
      return;
    }
    onChange(rows.filter((r) => r.rowKey !== rowKey));
  };

  const applyEven = () => {
    const ids = rows.map((r) => r.user_id).filter(Boolean);
    const unique = [...new Set(ids)];
    if (!unique.length || cost <= 0) return;
    onChange(
      evenSplitAmounts(unique, cost).map((s) => ({
        rowKey: newRowKey(),
        user_id: s.user_id,
        amount: String(s.amount_twd),
      })),
    );
  };

  const applyQuickEvenAll = () => {
    const ids = parties.map((p) => p.id).filter(Boolean);
    if (!ids.length || cost <= 0) return;
    onChange(
      evenSplitAmounts(ids, cost).map((s) => ({
        rowKey: newRowKey(),
        user_id: s.user_id,
        amount: String(s.amount_twd),
      })),
    );
  };

  const applyOneFull = (userId: string) => {
    if (!userId || cost <= 0) return;
    onChange([{ rowKey: newRowKey(), user_id: userId, amount: String(cost) }]);
  };

  const quickDisabled = cost <= 0 || parties.length === 0;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "6px",
        padding: "8px",
        borderRadius: "6px",
        border: "1px solid var(--ft-hover-wash)",
        background: "var(--ft-glass-bg)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
          flexWrap: "wrap",
        }}
      >
        <span
          style={{
            fontSize: "0.75rem",
            fontWeight: 600,
            color: "var(--ft-text-secondary)",
          }}
        >
          {title}
        </span>
        <span
          style={{
            fontSize: "0.65rem",
            color: ok ? "var(--ft-success)" : "var(--ft-warning)",
          }}
        >
          {t("splitEditor.summary", {
            sum: formatMoney(sum, "TWD"),
            cost: formatMoney(cost, "TWD"),
          })}
        </span>
      </div>
      <span style={{ fontSize: "0.65rem", color: "var(--ft-text-faint)" }}>
        {helper}
      </span>

      {soloLabel ? (
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <input
            type="text"
            value={soloLabel}
            readOnly
            style={{ ...inputStyle, flex: 1, opacity: 0.85 }}
          />
          <input
            type="number"
            step="0.01"
            inputMode="decimal"
            value={rows[0]?.amount ?? ""}
            onChange={(e) =>
              onChange([
                {
                  rowKey: rows[0]?.rowKey || newRowKey(),
                  user_id: currentUserId || "",
                  amount: e.target.value,
                },
              ])
            }
            placeholder={
              cost > 0 ? String(cost) : t("splitEditor.amountPlaceholder")
            }
            style={amountInputStyle}
          />
        </div>
      ) : (
        rows.map((row) => (
          <div
            key={row.rowKey}
            style={{ display: "flex", gap: "6px", alignItems: "center" }}
          >
            <div style={{ flex: "1 1 0", minWidth: 0 }}>
              <AppSelect
                value={row.user_id}
                onChange={(v) => setRow(row.rowKey, { user_id: v })}
                options={options}
                placeholder={t("splitEditor.partyPlaceholder")}
                aria-label={t("splitEditor.partyAria", { title })}
              />
            </div>
            <input
              type="number"
              step="0.01"
              inputMode="decimal"
              value={row.amount}
              onChange={(e) => setRow(row.rowKey, { amount: e.target.value })}
              placeholder={t("splitEditor.amountPlaceholder")}
              style={amountInputStyle}
            />
            <button
              type="button"
              onClick={() => removeRow(row.rowKey)}
              style={{
                background: "transparent",
                border: "none",
                color: "var(--ft-danger-text)",
                cursor: "pointer",
                fontSize: "0.75rem",
                flexShrink: 0,
              }}
              aria-label={t("splitEditor.removeAria")}
            >
              {t("splitEditor.delete")}
            </button>
          </div>
        ))
      )}

      {!soloLabel ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
          <button type="button" onClick={addRow} style={chipBtn}>
            {t("splitEditor.addRow")}
          </button>
          <button type="button" onClick={applyEven} style={chipBtn}>
            {t("splitEditor.evenSelected")}
          </button>
          {showQuickEvenSplit ? (
            <button
              type="button"
              onClick={applyQuickEvenAll}
              disabled={quickDisabled}
              style={{
                ...chipBtn,
                opacity: quickDisabled ? 0.45 : 1,
                cursor: quickDisabled ? "not-allowed" : "pointer",
              }}
              title={t("splitEditor.quickEvenTitle")}
            >
              {t("splitEditor.quickEvenAll")}
            </button>
          ) : null}
          {onCopyFromPay ? (
            <button type="button" onClick={onCopyFromPay} style={chipBtn}>
              {t("splitEditor.copyFromPay")}
            </button>
          ) : null}
          {currentUserId ? (
            <button
              type="button"
              onClick={() => applyOneFull(currentUserId)}
              style={chipBtn}
            >
              {t("splitEditor.selfFull")}
            </button>
          ) : null}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => applyOneFull(currentUserId || "")}
          style={chipBtn}
        >
          {t("splitEditor.fillFullCost")}
        </button>
      )}
    </div>
  );
}

const chipBtn: React.CSSProperties = {
  padding: "4px 8px",
  borderRadius: "6px",
  border: "1px solid var(--ft-glass-border)",
  background: "transparent",
  color: "var(--ft-text-muted)",
  fontSize: "0.65rem",
  cursor: "pointer",
};

const inputStyle: React.CSSProperties = {
  padding: "8px",
  borderRadius: "6px",
  border: "1px solid var(--ft-glass-border)",
  background: "var(--ft-overlay-scrim)",
  color: "var(--ft-text)",
  width: "100%",
  boxSizing: "border-box",
};

/** Wide enough for large TWD amounts (e.g. 12665785.00) without clipping */
const amountInputStyle: React.CSSProperties = {
  ...inputStyle,
  width: "156px",
  minWidth: "156px",
  maxWidth: "100%",
  flex: "0 0 156px",
  fontSize: "var(--ft-mobile-input-font-size, 0.8rem)",
  fontVariantNumeric: "tabular-nums",
  padding: "8px 6px",
  // Drop native spinners so digits aren't clipped in the narrow column
  appearance: "textfield",
  MozAppearance: "textfield",
};

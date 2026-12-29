import { Plus, RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";
import { displayMoney } from "@/shared/lib/displayMoney";
import { useAmountsVisible } from "@/shared/lib/useAmountsVisible";
import { useNetWorthHistoryQuery } from "@/shared/lib/useNetWorthHistoryQuery";
import {
  computePeriodSummary,
  filterSnapshotsByRange,
  type GrowthDelta,
  hasAnyLoans,
  type NetWorthRange,
  type NetWorthSnapshotInput,
  type NetWorthSnapshotRecord,
} from "@/shared/model/finance/netWorthHistory";
import { DialogShell } from "@/shared/ui/DialogShell";
import { BlockBusy, PartialLoadBars } from "@/shared/ui/partialLoad";
import { ft } from "@/shared/ui/tokens";
import { NetWorthAllocationChart } from "./NetWorthAllocationChart";
import { NetWorthSnapshotForm } from "./NetWorthSnapshotForm";
import { NetWorthSnapshotList } from "./NetWorthSnapshotList";
import { NetWorthTimelineChart } from "./NetWorthTimelineChart";

const RANGE_OPTIONS: ReadonlyArray<{ value: NetWorthRange; label: string }> = [
  { value: "6m", label: "近 6 個月" },
  { value: "12m", label: "近 12 個月" },
  { value: "all", label: "全部" },
];

function formatDeltaText(
  delta: GrowthDelta | null,
  amountsVisible: boolean,
): { main: string; sub: string; color: string } {
  if (!delta) {
    return { main: "—", sub: "需要至少 2 筆快照", color: ft.textMuted };
  }
  const color =
    delta.amount > 0 ? ft.success : delta.amount < 0 ? ft.danger : ft.text;
  const main = displayMoney(amountsVisible, delta.amount, "TWD", {
    signed: true,
  });
  const sub =
    delta.percent === null
      ? "基期為 0"
      : `${delta.percent > 0 ? "+" : ""}${delta.percent.toFixed(2)}%`;
  return { main, sub, color };
}

export function NetWorthHistoryPanel() {
  const amountsVisible = useAmountsVisible();
  const {
    snapshots,
    currentMonth,
    loading,
    error,
    mutating,
    refreshCurrentMonth,
    upsertSnapshot,
    deleteSnapshot,
    clearError,
  } = useNetWorthHistoryQuery(true);

  const [range, setRange] = useState<NetWorthRange>("12m");
  const [deductLoans, setDeductLoans] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [formState, setFormState] = useState<
    | { mode: "closed" }
    | { mode: "create" }
    | { mode: "edit"; snapshot: NetWorthSnapshotRecord }
  >({ mode: "closed" });
  const [pendingDelete, setPendingDelete] =
    useState<NetWorthSnapshotRecord | null>(null);

  const anyLoans = useMemo(() => hasAnyLoans(snapshots), [snapshots]);
  const hasCurrentMonth = useMemo(
    () =>
      Boolean(currentMonth) &&
      snapshots.some((s) => s.year_month === currentMonth),
    [snapshots, currentMonth],
  );
  const captureButtonLabel = hasCurrentMonth
    ? "立即更新本月快照"
    : "立即拍攝本月快照";
  const effectiveDeductLoans = anyLoans && deductLoans;

  const visibleSnapshots = useMemo(
    () => filterSnapshotsByRange(snapshots, range, currentMonth || undefined),
    [snapshots, range, currentMonth],
  );

  const summary = useMemo(
    () => computePeriodSummary(visibleSnapshots, effectiveDeductLoans),
    [visibleSnapshots, effectiveDeductLoans],
  );

  const isCold = loading && snapshots.length === 0;
  if (isCold) {
    return <PartialLoadBars rows={6} minHeight={280} label="載入淨資產歷史…" />;
  }

  const momDisplay = formatDeltaText(summary.momDelta, amountsVisible);
  const periodDisplay = formatDeltaText(summary.periodDelta, amountsVisible);

  const handleRefreshCurrentMonth = async () => {
    try {
      await refreshCurrentMonth();
    } catch {
      // Error surfaced via hook error alert
    }
  };

  const handleSaveForm = async (
    month: string,
    input: NetWorthSnapshotInput,
  ) => {
    try {
      await upsertSnapshot(month, input);
      setSelectedMonth(month);
      setFormState({ mode: "closed" });
    } catch {
      // Error surfaced via hook error alert; keep form open
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const month = pendingDelete.year_month;
    try {
      await deleteSnapshot(month);
      if (selectedMonth === month) setSelectedMonth(null);
      setPendingDelete(null);
    } catch {
      // Error surfaced via hook error alert; keep confirm dialog open
    }
  };

  const rangeLabel =
    RANGE_OPTIONS.find((r) => r.value === range)?.label ?? "區間";
  const isFormOpen = formState.mode !== "closed";
  const isDeleteOpen = pendingDelete !== null;
  const isAnyDialogOpen = isFormOpen || isDeleteOpen;

  const errorBanner = error ? (
    <p
      role="alert"
      aria-live="assertive"
      style={{
        textAlign: "center",
        margin: 0,
        padding: "0.5rem 0.75rem",
        fontSize: "0.85rem",
        borderRadius: "6px",
        background: "var(--ft-surface-raised)",
        color: ft.danger,
      }}
    >
      {error}
    </p>
  ) : null;

  return (
    <BlockBusy
      busy={loading || mutating}
      label="更新淨資產快照…"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "1rem",
        minHeight: 0,
        minWidth: 0,
      }}
    >
      {/* Toolbar */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px 12px",
        }}
      >
        <fieldset
          aria-label="時間區間"
          style={{
            display: "flex",
            gap: "6px",
            flexWrap: "wrap",
            border: "none",
            margin: 0,
            padding: 0,
            minWidth: 0,
          }}
        >
          {RANGE_OPTIONS.map((opt) => {
            const active = range === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => setRange(opt.value)}
                style={{
                  margin: 0,
                  padding: "6px 12px",
                  minHeight: "36px",
                  borderRadius: "16px",
                  fontFamily: "inherit",
                  fontSize: "0.8rem",
                  cursor: "pointer",
                  backgroundColor: active ? ft.accentSoft : ft.hoverWash,
                  color: active ? ft.accentText : ft.textMuted,
                  border: `1px solid ${active ? ft.accentBorder : ft.border}`,
                  fontWeight: active ? 600 : 400,
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </fieldset>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "8px",
          }}
        >
          {anyLoans ? (
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "0.8rem",
                color: ft.textSecondary,
                cursor: "pointer",
                minHeight: "36px",
              }}
            >
              <input
                type="checkbox"
                checked={deductLoans}
                onChange={(e) => setDeductLoans(e.target.checked)}
              />
              扣除貸款餘額（資產 − 貸款）
            </label>
          ) : null}

          <button
            type="button"
            className="ft-btn"
            disabled={mutating}
            onClick={() => void handleRefreshCurrentMonth()}
            style={{
              minHeight: "38px",
              padding: "0 12px",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "0.8rem",
            }}
          >
            <RefreshCw size={14} aria-hidden />
            {captureButtonLabel}
          </button>

          <button
            type="button"
            className="ft-btn ft-btn-primary"
            disabled={mutating}
            onClick={() => {
              clearError();
              setPendingDelete(null);
              setFormState({ mode: "create" });
            }}
            style={{
              minHeight: "38px",
              padding: "0 12px",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "0.8rem",
            }}
          >
            <Plus size={14} aria-hidden />
            補登歷史快照
          </button>
        </div>
      </div>

      {/* Error banner (shown at page level only when no dialog is open) */}
      {!isAnyDialogOpen ? errorBanner : null}

      {/* Centered add/edit dialog */}
      <DialogShell
        layer="dialog"
        open={isFormOpen}
        onClose={() => {
          if (!mutating) setFormState({ mode: "closed" });
        }}
        ariaLabel={
          formState.mode === "edit" ? "編輯淨資產快照" : "補登淨資產快照"
        }
        contentStyle={{
          maxWidth: "520px",
          background: "var(--ft-glass-bg)",
          borderRadius: "12px",
          border: `1px solid ${ft.border}`,
          boxShadow: "0 20px 50px var(--ft-overlay-scrim)",
        }}
      >
        {formState.mode !== "closed" ? (
          <>
            {errorBanner ? (
              <div style={{ padding: "1.25rem 1.25rem 0" }}>{errorBanner}</div>
            ) : null}
            <NetWorthSnapshotForm
              key={
                formState.mode === "edit"
                  ? `edit-${formState.snapshot.year_month}`
                  : "create"
              }
              mode={formState.mode}
              embedded
              currentMonth={currentMonth}
              initialSnapshot={
                formState.mode === "edit" ? formState.snapshot : null
              }
              submitting={mutating}
              onSubmit={handleSaveForm}
              onCancel={() => setFormState({ mode: "closed" })}
            />
          </>
        ) : null}
      </DialogShell>

      {/* Centered delete confirmation dialog */}
      <DialogShell
        layer="dialog"
        open={isDeleteOpen}
        onClose={() => {
          if (!mutating) setPendingDelete(null);
        }}
        ariaLabel="確認刪除快照"
        contentStyle={{
          maxWidth: "420px",
          background: "var(--ft-glass-bg)",
          borderRadius: "12px",
          border: `1px solid ${ft.danger}`,
          padding: "1.25rem",
          boxShadow: "0 20px 50px var(--ft-overlay-scrim)",
        }}
      >
        {pendingDelete ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "1rem",
            }}
          >
            {errorBanner}
            <p
              style={{
                margin: 0,
                fontSize: "0.95rem",
                color: ft.text,
                lineHeight: 1.5,
              }}
            >
              確定要刪除 <strong>{pendingDelete.year_month}</strong>{" "}
              的淨資產快照嗎？
            </p>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "8px",
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                className="ft-btn"
                disabled={mutating}
                onClick={() => setPendingDelete(null)}
                style={{ minHeight: "38px", padding: "0 14px" }}
              >
                取消
              </button>
              <button
                type="button"
                className="ft-btn"
                disabled={mutating}
                onClick={() => void handleConfirmDelete()}
                style={{
                  minHeight: "38px",
                  padding: "0 14px",
                  color: ft.danger,
                  borderColor: ft.danger,
                }}
              >
                確認刪除
              </button>
            </div>
          </div>
        ) : null}
      </DialogShell>

      {/* Empty state */}
      {visibleSnapshots.length === 0 ? (
        <div
          className="glass-panel"
          style={{
            padding: "2rem 1.25rem",
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: "1rem",
              fontWeight: 600,
              color: ft.text,
            }}
          >
            尚無淨資產歷史快照
          </p>
          <p style={{ margin: 0, fontSize: "0.85rem", color: ft.textMuted }}>
            系統將於每月 1 號
            00:05（台北時間）自動封存上個月淨資產快照；您也可立即點擊「立即拍攝本月快照」或「補登歷史快照」建立第一筆紀錄。
          </p>
        </div>
      ) : (
        <>
          {/* 3 KPI cards */}
          <section
            aria-label="淨資產摘要指標"
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
              gap: "10px",
            }}
          >
            <div className="glass-panel" style={{ padding: "12px 14px" }}>
              <div style={{ fontSize: "0.75rem", color: ft.textMuted }}>
                {effectiveDeductLoans ? "最新扣債淨值" : "最新淨資產"}
              </div>
              <div
                style={{
                  fontSize: "1.18rem",
                  fontWeight: 700,
                  color:
                    (summary.latestValue ?? 0) < 0 ? ft.danger : ft.accentPale,
                  marginTop: 4,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {summary.latestValue === null
                  ? "—"
                  : displayMoney(amountsVisible, summary.latestValue, "TWD")}
              </div>
              <div
                style={{
                  fontSize: "0.72rem",
                  color: ft.textMuted,
                  marginTop: 4,
                }}
              >
                {summary.latest
                  ? `${summary.latest.year_month}（${summary.latest.source === "manual" ? "手動" : "自動"}）`
                  : "—"}
              </div>
            </div>

            <div className="glass-panel" style={{ padding: "12px 14px" }}>
              <div style={{ fontSize: "0.75rem", color: ft.textMuted }}>
                較上期變動
              </div>
              <div
                style={{
                  fontSize: "1.18rem",
                  fontWeight: 700,
                  color: momDisplay.color,
                  marginTop: 4,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {momDisplay.main}
              </div>
              <div
                style={{
                  fontSize: "0.72rem",
                  color: ft.textMuted,
                  marginTop: 4,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {momDisplay.sub}
              </div>
            </div>

            <div className="glass-panel" style={{ padding: "12px 14px" }}>
              <div style={{ fontSize: "0.75rem", color: ft.textMuted }}>
                {rangeLabel}累計變動
              </div>
              <div
                style={{
                  fontSize: "1.18rem",
                  fontWeight: 700,
                  color: periodDisplay.color,
                  marginTop: 4,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {periodDisplay.main}
              </div>
              <div
                style={{
                  fontSize: "0.72rem",
                  color: ft.textMuted,
                  marginTop: 4,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {summary.start &&
                summary.latest &&
                summary.start !== summary.latest
                  ? `${summary.start.year_month} → ${summary.latest.year_month}（${periodDisplay.sub}）`
                  : periodDisplay.sub}
              </div>
            </div>
          </section>

          <NetWorthTimelineChart
            snapshots={visibleSnapshots}
            deductLoans={effectiveDeductLoans}
            amountsVisible={amountsVisible}
            selectedMonth={selectedMonth}
            onSelectMonth={setSelectedMonth}
          />

          <NetWorthAllocationChart
            snapshots={visibleSnapshots}
            amountsVisible={amountsVisible}
          />

          <NetWorthSnapshotList
            snapshots={visibleSnapshots}
            deductLoans={effectiveDeductLoans}
            showLoans={anyLoans}
            amountsVisible={amountsVisible}
            disabled={mutating}
            onEdit={(snapshot) => {
              clearError();
              setPendingDelete(null);
              setFormState({ mode: "edit", snapshot });
            }}
            onDelete={(snapshot) => {
              clearError();
              setFormState({ mode: "closed" });
              setPendingDelete(snapshot);
            }}
          />
        </>
      )}
    </BlockBusy>
  );
}

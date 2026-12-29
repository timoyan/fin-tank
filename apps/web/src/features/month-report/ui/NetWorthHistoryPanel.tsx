import { Plus, RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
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

const RANGE_OPTIONS: ReadonlyArray<{
  value: NetWorthRange;
  labelKey: string;
}> = [
  { value: "6m", labelKey: "netWorth.range6m" },
  { value: "12m", labelKey: "netWorth.range12m" },
  { value: "all", labelKey: "netWorth.rangeAll" },
];

function formatDeltaText(
  delta: GrowthDelta | null,
  amountsVisible: boolean,
  t: ReturnType<typeof useTranslation<"report">>["t"],
): { main: string; sub: string; color: string } {
  if (!delta) {
    return {
      main: "—",
      sub: t("netWorth.needTwoSnapshots"),
      color: ft.textMuted,
    };
  }
  const color =
    delta.amount > 0 ? ft.success : delta.amount < 0 ? ft.danger : ft.text;
  const main = displayMoney(amountsVisible, delta.amount, "TWD", {
    signed: true,
  });
  const sub =
    delta.percent === null
      ? t("netWorth.zeroBase")
      : `${delta.percent > 0 ? "+" : ""}${delta.percent.toFixed(2)}%`;
  return { main, sub, color };
}

export function NetWorthHistoryPanel() {
  const { t } = useTranslation("report");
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
    ? t("netWorth.updateCurrent")
    : t("netWorth.captureCurrent");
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
    return (
      <PartialLoadBars rows={6} minHeight={280} label={t("netWorth.loading")} />
    );
  }

  const momDisplay = formatDeltaText(summary.momDelta, amountsVisible, t);
  const periodDisplay = formatDeltaText(summary.periodDelta, amountsVisible, t);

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

  const rangeOpt = RANGE_OPTIONS.find((r) => r.value === range);
  const rangeLabel = rangeOpt ? t(rangeOpt.labelKey) : "";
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
      label={t("netWorth.updating")}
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
          aria-label={t("netWorth.rangeAria")}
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
                {t(opt.labelKey)}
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
              {t("netWorth.deductLoans")}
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
            {t("netWorth.addHistorical")}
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
          formState.mode === "edit"
            ? t("netWorth.editDialogAria")
            : t("netWorth.createDialogAria")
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
        ariaLabel={t("netWorth.deleteDialogAria")}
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
              {t("netWorth.confirmDeleteText", {
                month: pendingDelete.year_month,
              })}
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
                {t("netWorth.cancel")}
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
                {t("netWorth.confirmDelete")}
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
            {t("netWorth.emptyTitle")}
          </p>
          <p style={{ margin: 0, fontSize: "0.85rem", color: ft.textMuted }}>
            {t("netWorth.emptyHint")}
          </p>
        </div>
      ) : (
        <>
          {/* 3 KPI cards */}
          <section
            aria-label={t("netWorth.kpiAria")}
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
              gap: "10px",
            }}
          >
            <div className="glass-panel" style={{ padding: "12px 14px" }}>
              <div style={{ fontSize: "0.75rem", color: ft.textMuted }}>
                {effectiveDeductLoans
                  ? t("netWorth.latestAfterLoans")
                  : t("netWorth.latestTotal")}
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
                  ? `${summary.latest.year_month} (${
                      summary.latest.source === "manual"
                        ? t("netWorth.sourceManual")
                        : t("netWorth.sourceAuto")
                    })`
                  : "—"}
              </div>
            </div>

            <div className="glass-panel" style={{ padding: "12px 14px" }}>
              <div style={{ fontSize: "0.75rem", color: ft.textMuted }}>
                {t("netWorth.momDelta")}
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
                {t("netWorth.periodDelta", { range: rangeLabel })}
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

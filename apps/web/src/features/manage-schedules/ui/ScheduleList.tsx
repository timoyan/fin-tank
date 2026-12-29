import { useTranslation } from "react-i18next";
import { formatInstrumentLabel } from "@/entities/portfolio";
import { nextOccurrence } from "@/entities/schedule";
import { formatTankLabel } from "@/entities/tank";
import { formatMoney } from "@/shared/lib/formatMoney";
import { todayLocalYmd } from "@/shared/model/finance/scheduleTime";
import type {
  CategoryItem,
  Instrument,
  ScheduleRule,
  Tank,
  TankTypeDefinition,
} from "@/shared/model/finance/types";
import { formatScheduleMeta } from "./formatScheduleMeta";
import { actionRowStyle, btnGhost, mutedText } from "./schedulePanelStyles";

export type ScheduleListProps = {
  schedules: ScheduleRule[];
  tanks: Tank[];
  tankTypes: TankTypeDefinition[];
  categories: CategoryItem[];
  instruments: Instrument[];
  emptyText?: string;
  onDelete: (id: string) => void;
  onEdit?: (rule: ScheduleRule) => void;
  onTogglePause?: (rule: ScheduleRule) => void;
  onRebuild?: (rule: ScheduleRule) => void;
  onDismiss?: (rule: ScheduleRule) => void;
  /** legacy 對照列表 */
  legacyMode?: boolean;
};

function ruleSummary(
  schedule: ScheduleRule,
  tanks: Tank[],
  tankTypes: TankTypeDefinition[],
  categories: CategoryItem[],
  instruments: Instrument[],
  instrumentFallback: string,
  unknownCategory: string,
): string {
  const sk = schedule.kind || "cash";
  const sourceTank = tanks.find((t) => t.id === schedule.source_funding_id);
  const sourceName = sourceTank
    ? formatTankLabel(sourceTank, tankTypes || [])
    : "?";
  const destTank = schedule.dest_funding_id
    ? tanks.find((t) => t.id === schedule.dest_funding_id)
    : null;
  const destName = destTank
    ? formatTankLabel(destTank, tankTypes || [])
    : schedule.dest_funding_id
      ? "?"
      : null;
  const catName = schedule.category_id
    ? categories.find((c) => c.id === schedule.category_id)?.name
    : null;
  const inst = schedule.instrument_id
    ? instruments.find((i) => i.id === schedule.instrument_id)
    : null;
  const instName = inst ? formatInstrumentLabel(inst) : null;

  if (sk === "transfer") return `${sourceName} → ${destName}`;
  if (sk === "invest_buy")
    return `${instName || instrumentFallback} · ${sourceName}`;
  return catName || unknownCategory;
}

/** 既有排程列表（v2 或 legacy 對照） */
export function ScheduleList({
  schedules,
  tanks,
  tankTypes,
  categories,
  instruments,
  emptyText,
  onDelete,
  onEdit,
  onTogglePause,
  onRebuild,
  onDismiss,
  legacyMode = false,
}: ScheduleListProps) {
  const { t } = useTranslation("schedules");
  const today = todayLocalYmd();
  const resolvedEmptyText = emptyText ?? t("empty.defaultList");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
      {schedules.length === 0 ? (
        <p style={mutedText}>{resolvedEmptyText}</p>
      ) : (
        schedules.map((schedule) => {
          const sk = schedule.kind || "cash";
          const summary = ruleSummary(
            schedule,
            tanks,
            tankTypes,
            categories,
            instruments,
            t("empty.instrumentFallback"),
            t("empty.unknownCategory"),
          );
          const amountColor =
            sk === "cash"
              ? schedule.amount > 0
                ? "var(--ft-success)"
                : "var(--ft-danger-rose)"
              : "var(--ft-text-secondary)";
          const next = legacyMode ? null : nextOccurrence(schedule, today);
          const paused = schedule.is_paused === 1;

          return (
            <div
              key={schedule.id}
              className="glass-panel-light"
              data-testid={
                legacyMode
                  ? `legacy-schedule-${schedule.id}`
                  : `schedule-${schedule.id}`
              }
              style={{
                padding: "0.75rem 1rem",
                paddingRight: legacyMode ? "1rem" : "2rem",
                borderRadius: "8px",
                position: "relative",
                opacity: paused ? 0.7 : 1,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: "4px",
                  gap: "8px",
                  alignItems: "center",
                }}
              >
                <span
                  style={{
                    fontWeight: 500,
                    fontSize: "0.85rem",
                    color: "var(--ft-text-secondary)",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    flexWrap: "wrap",
                  }}
                >
                  <span
                    style={{
                      fontSize: "0.65rem",
                      padding: "1px 6px",
                      borderRadius: "4px",
                      background: "var(--ft-accent-soft)",
                      color: "var(--ft-accent)",
                      fontWeight: 600,
                    }}
                  >
                    {t(`kinds.${sk}`)}
                  </span>
                  {paused && (
                    <span
                      style={{
                        fontSize: "0.65rem",
                        padding: "1px 6px",
                        borderRadius: "4px",
                        background: "var(--ft-border-subtle)",
                        color: "var(--ft-text-muted)",
                      }}
                    >
                      {t("status.paused")}
                    </span>
                  )}
                  {legacyMode && (
                    <span
                      style={{
                        fontSize: "0.65rem",
                        padding: "1px 6px",
                        borderRadius: "4px",
                        background: "var(--ft-accent-soft)",
                        color: "var(--ft-warning)",
                      }}
                    >
                      {t("status.legacy")}
                    </span>
                  )}
                  {schedule.name}
                </span>
                <span
                  style={{
                    fontWeight: "bold",
                    fontSize: "0.85rem",
                    color: amountColor,
                    whiteSpace: "nowrap",
                  }}
                >
                  {sk === "cash"
                    ? formatMoney(schedule.amount, "TWD", { signed: true })
                    : formatMoney(Math.abs(schedule.amount), "TWD")}
                </span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: "0.7rem",
                  color: "var(--ft-text-muted)",
                  gap: "8px",
                  flexWrap: "wrap",
                }}
              >
                <span>
                  {formatScheduleMeta({
                    frequency: schedule.frequency || "monthly",
                    dayOfMonth: schedule.dayOfMonth,
                    weekday: schedule.weekday,
                    monthOfYear: schedule.monthOfYear,
                    interval: schedule.interval || 1,
                    intervalYears: schedule.intervalYears,
                    intervalMonths: schedule.intervalMonths,
                    intervalWeeks: schedule.intervalWeeks,
                    intervalDays: schedule.intervalDays,
                  })}
                  {!legacyMode && (
                    <>
                      {" · "}
                      {next
                        ? t("status.nextOccurrence", { date: next })
                        : t("status.noNext")}
                    </>
                  )}
                </span>
                <span>{summary}</span>
              </div>

              <div style={actionRowStyle}>
                {legacyMode ? (
                  <>
                    {onRebuild && (
                      <button
                        type="button"
                        style={btnGhost}
                        onClick={() => onRebuild(schedule)}
                      >
                        {t("actions.rebuild")}
                      </button>
                    )}
                    {onDismiss && (
                      <button
                        type="button"
                        style={btnGhost}
                        onClick={() => onDismiss(schedule)}
                      >
                        {t("actions.dismiss")}
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    {onEdit && (
                      <button
                        type="button"
                        style={btnGhost}
                        onClick={() => onEdit(schedule)}
                      >
                        {t("actions.edit")}
                      </button>
                    )}
                    {onTogglePause && (
                      <button
                        type="button"
                        style={btnGhost}
                        onClick={() => onTogglePause(schedule)}
                      >
                        {paused ? t("actions.resume") : t("actions.pause")}
                      </button>
                    )}
                  </>
                )}
              </div>

              {!legacyMode && (
                <button
                  type="button"
                  onClick={() => onDelete(schedule.id)}
                  className="delete-btn"
                  title={t("actions.deleteTitle")}
                >
                  ✕
                </button>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

import type React from "react";
import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import { nextOccurrence } from "@/entities/schedule";
import { formatMoney } from "@/shared/lib/formatMoney";
import { useMergedSchedules } from "@/shared/lib/usePersonalDomainQuery";
import { useCatalogSessionEnabled } from "@/shared/model/appContext";
import { todayLocalYmd } from "@/shared/model/finance/scheduleTime";
import { useFinanceStore } from "@/shared/model/finance/store";
import { formatScheduleMeta } from "./formatScheduleMeta";
import { btnGhost, sectionTitleWarn } from "./schedulePanelStyles";

type ScheduleRulesPanelProps = {
  selectedId?: string | null;
  creating?: boolean;
  rebuildFromId?: string | null;
  /** 外層已有頁面標題時隱藏本列標題／說明 */
  hideTitle?: boolean;
  onSelect?: (id: string) => void;
  onCreateNew?: () => void;
  onSelectLegacy?: (id: string) => void;
  /** 忽略舊規則後（已寫入 dismissed）通知父層清除重建選取 */
  onDismissLegacy?: (id: string) => void;
};

/** 排程左側列表（選取後由右側工作區顯示明細／表單） */
export default function ScheduleRulesPanel({
  selectedId = null,
  creating = false,
  rebuildFromId = null,
  hideTitle = false,
  onSelect,
  onSelectLegacy,
  onDismissLegacy,
}: ScheduleRulesPanelProps) {
  const { t } = useTranslation("schedules");
  const listScrollRef = useRef<HTMLDivElement>(null);
  const storeSchedules = useFinanceStore(useShallow((s) => s.schedules));
  const catalogEnabled = useCatalogSessionEnabled();
  const { value: schedules } = useMergedSchedules(
    storeSchedules,
    catalogEnabled,
  );
  const saveSchedule = useFinanceStore((s) => s.saveSchedule);
  const today = todayLocalYmd();

  useEffect(() => {
    const targetId = rebuildFromId ?? selectedId;
    if (!targetId) return;
    const el = listScrollRef.current?.querySelector(
      `[data-schedule-id="${targetId}"]`,
    );
    el?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [rebuildFromId, selectedId]);

  const { v2Schedules, legacyPending } = useMemo(() => {
    const active = schedules.filter((s) => s.is_deleted === 0);
    const v2 = active.filter((s) => s.rule_model === "v2");
    const sortedV2 = [...v2].sort((a, b) => {
      const nextA = nextOccurrence(a, today);
      const nextB = nextOccurrence(b, today);
      if (!nextA && !nextB) {
        return a.name.localeCompare(b.name, "zh-Hant");
      }
      if (!nextA) return 1;
      if (!nextB) return -1;
      const byDate = nextA.localeCompare(nextB);
      if (byDate !== 0) return byDate;
      return a.name.localeCompare(b.name, "zh-Hant");
    });
    return {
      v2Schedules: sortedV2,
      legacyPending: active.filter(
        (s) =>
          s.rule_model !== "v2" && (s.legacy_status ?? "pending") === "pending",
      ),
    };
  }, [schedules, today]);

  return (
    <div
      className="glass-panel"
      style={{
        padding: "1.5rem",
        display: "flex",
        flexDirection: "column",
        gap: "1rem",
        height: "100%",
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      {hideTitle ? null : (
        <>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexShrink: 0,
              gap: 8,
            }}
          >
            <h2 style={listTitle}>{t("title")}</h2>
          </div>
          <p
            style={{
              margin: 0,
              fontSize: "0.75rem",
              color: "var(--ft-text-muted)",
              flexShrink: 0,
            }}
          >
            {t("subtitle")}
          </p>
        </>
      )}

      <div
        ref={listScrollRef}
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "8px",
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          overscrollBehavior: "contain",
        }}
      >
        {v2Schedules.length === 0 ? (
          <div style={{ color: "var(--ft-text-faint)", fontSize: "0.85rem" }}>
            {t("empty.noV2")}
          </div>
        ) : (
          v2Schedules.map((rule) => {
            const selected =
              !creating && !rebuildFromId && selectedId === rule.id;
            const next = nextOccurrence(rule, today);
            const paused = rule.is_paused === 1;
            const sk = rule.kind || "cash";
            return (
              <button
                key={rule.id}
                type="button"
                data-schedule-id={rule.id}
                onClick={() => onSelect?.(rule.id)}
                className="glass-panel-light"
                style={{
                  ...listItemBase,
                  border: selected
                    ? "1px solid var(--ft-accent-soft)"
                    : "1px solid var(--ft-hover-wash)",
                  background: selected
                    ? "var(--ft-accent-soft)"
                    : "transparent",
                  opacity: paused ? 0.75 : 1,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 8,
                    marginBottom: 4,
                  }}
                >
                  <div
                    style={{
                      fontWeight: 600,
                      color: "var(--ft-text-secondary)",
                      fontSize: "0.9rem",
                    }}
                  >
                    <span style={kindChip}>{t(`kinds.${sk}`)}</span>
                    {paused ? (
                      <span style={pausedChip}>{t("status.paused")}</span>
                    ) : null}
                    {rule.name}
                  </div>
                  <div
                    style={{
                      fontWeight: "bold",
                      fontSize: "0.85rem",
                      color:
                        sk === "cash"
                          ? rule.amount > 0
                            ? "var(--ft-success)"
                            : "var(--ft-danger-rose)"
                          : "var(--ft-text-secondary)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {sk === "cash"
                      ? formatMoney(rule.amount, "TWD", { signed: true })
                      : formatMoney(Math.abs(rule.amount), "TWD")}
                  </div>
                </div>
                <div
                  style={{ fontSize: "0.7rem", color: "var(--ft-text-faint)" }}
                >
                  {formatScheduleMeta({
                    frequency: rule.frequency || "monthly",
                    dayOfMonth: rule.dayOfMonth,
                    weekday: rule.weekday,
                    monthOfYear: rule.monthOfYear,
                    interval: rule.interval || 1,
                    intervalYears: rule.intervalYears,
                    intervalMonths: rule.intervalMonths,
                    intervalWeeks: rule.intervalWeeks,
                    intervalDays: rule.intervalDays,
                  })}
                  {" · "}
                  {next
                    ? t("status.nextOccurrence", { date: next })
                    : t("status.noNext")}
                </div>
              </button>
            );
          })
        )}

        {legacyPending.length > 0 && (
          <>
            <h3 style={{ ...sectionTitleWarn, marginTop: "0.75rem" }}>
              {t("legacy.sectionTitle")}
            </h3>
            {legacyPending.map((rule) => {
              const selected = rebuildFromId === rule.id;
              return (
                <div
                  key={rule.id}
                  className="glass-panel-light"
                  data-schedule-id={rule.id}
                  data-testid={`legacy-schedule-${rule.id}`}
                  style={{
                    ...listItemBase,
                    cursor: "default",
                    border: selected
                      ? "1px solid var(--ft-accent-soft)"
                      : "1px solid var(--ft-hover-wash)",
                    background: selected
                      ? "var(--ft-accent-soft)"
                      : "transparent",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onSelectLegacy?.(rule.id)}
                    style={{
                      display: "block",
                      width: "100%",
                      padding: 0,
                      margin: 0,
                      border: "none",
                      background: "transparent",
                      textAlign: "left",
                      cursor: "pointer",
                      color: "inherit",
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 600,
                        color: "var(--ft-text-secondary)",
                        fontSize: "0.9rem",
                      }}
                    >
                      <span style={legacyChip}>{t("status.legacy")}</span>
                      {rule.name}
                    </div>
                    <div
                      style={{
                        fontSize: "0.7rem",
                        color: "var(--ft-text-faint)",
                        marginTop: 4,
                      }}
                    >
                      {t("legacy.hint")}
                    </div>
                  </button>
                  <div style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      style={{ ...btnGhost, minHeight: 28, padding: "2px 8px" }}
                      onClick={() => {
                        saveSchedule({
                          ...rule,
                          rule_model: "legacy",
                          legacy_status: "dismissed",
                        });
                        onDismissLegacy?.(rule.id);
                      }}
                    >
                      {t("actions.dismiss")}
                    </button>
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>

      {creating ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.7rem",
            color: "var(--ft-accent)",
            flexShrink: 0,
          }}
        >
          {t("status.creating")}
        </p>
      ) : null}
    </div>
  );
}

const listTitle: React.CSSProperties = {
  margin: 0,
  fontSize: "1.25rem",
  color: "var(--ft-accent)",
  fontWeight: "bold",
};

const listItemBase: React.CSSProperties = {
  padding: "0.75rem 1rem",
  borderRadius: "8px",
  textAlign: "left",
  cursor: "pointer",
  color: "inherit",
  width: "100%",
  boxSizing: "border-box",
};

const kindChip: React.CSSProperties = {
  fontSize: "0.65rem",
  padding: "1px 6px",
  borderRadius: "4px",
  background: "var(--ft-accent-soft)",
  color: "var(--ft-accent)",
  fontWeight: 600,
  marginRight: 6,
};

const pausedChip: React.CSSProperties = {
  fontSize: "0.65rem",
  padding: "1px 6px",
  borderRadius: "4px",
  background: "var(--ft-border-subtle)",
  color: "var(--ft-text-muted)",
  marginRight: 6,
};

const legacyChip: React.CSSProperties = {
  fontSize: "0.65rem",
  padding: "1px 6px",
  borderRadius: "4px",
  background: "var(--ft-accent-soft)",
  color: "var(--ft-warning)",
  fontWeight: 600,
  marginRight: 6,
};

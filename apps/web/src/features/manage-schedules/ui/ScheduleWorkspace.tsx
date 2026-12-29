import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import type { ScheduleRule } from "@/entities/schedule";
import { useMergedSchedules } from "@/shared/lib/usePersonalDomainQuery";
import { useCatalogSessionEnabled } from "@/shared/model/appContext";
import { useFinanceStore } from "@/shared/model/finance/store";
import { ScheduleCreateForm } from "./ScheduleCreateForm";
import ScheduleMonthCalendar from "./ScheduleMonthCalendar";
import {
  btnCancel,
  btnGhost,
  panelShellStyle,
  panelTitle,
} from "./schedulePanelStyles";

export type ScheduleWorkspaceProps = {
  selectedId?: string | null;
  creating?: boolean;
  rebuildFromId?: string | null;
  onClose?: () => void;
  onSaved?: (id: string) => void;
  onDeleted?: () => void;
  /** 手機 detail：顯示返回列表 */
  showBack?: boolean;
  /** 月曆點選排程 */
  onSelectSchedule?: (id: string) => void;
};

/** 排程右側工作區（對齊共享帳本 inline drawer） */
export default function ScheduleWorkspace({
  selectedId = null,
  creating = false,
  rebuildFromId = null,
  onClose,
  onSaved,
  onDeleted,
  showBack = false,
  onSelectSchedule,
}: ScheduleWorkspaceProps) {
  const { t } = useTranslation("schedules");
  const storeSchedules = useFinanceStore(useShallow((s) => s.schedules));
  const catalogEnabled = useCatalogSessionEnabled();
  const { value: schedules } = useMergedSchedules(
    storeSchedules,
    catalogEnabled,
  );
  const saveSchedule = useFinanceStore((s) => s.saveSchedule);
  const deleteSchedule = useFinanceStore((s) => s.deleteSchedule);

  const selected = useMemo(
    () =>
      selectedId
        ? schedules.find((s) => s.id === selectedId && s.is_deleted === 0)
        : undefined,
    [schedules, selectedId],
  );
  const rebuildSource = useMemo(
    () =>
      rebuildFromId
        ? schedules.find((s) => s.id === rebuildFromId && s.is_deleted === 0)
        : undefined,
    [schedules, rebuildFromId],
  );

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formRebuildFromId, setFormRebuildFromId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (creating) {
      setEditingId(null);
      setFormRebuildFromId(null);
      setFormOpen(true);
      return;
    }
    if (rebuildSource?.id) {
      setEditingId(null);
      setFormRebuildFromId(rebuildSource.id);
      setFormOpen(true);
      return;
    }
    if (selected?.id) {
      setEditingId(selected.id);
      setFormRebuildFromId(null);
      setFormOpen(true);
      return;
    }
    setEditingId(null);
    setFormRebuildFromId(null);
    setFormOpen(false);
  }, [creating, rebuildSource?.id, selected?.id]);

  const handleSave = (
    payload: Omit<ScheduleRule, "updated_at">,
    legacyId?: string | null,
  ) => {
    saveSchedule({
      ...payload,
      is_deleted: 0,
    } as ScheduleRule);

    if (legacyId) {
      const legacy = schedules.find((s) => s.id === legacyId);
      if (legacy) {
        saveSchedule({
          ...legacy,
          legacy_status: "rebuilt",
          rule_model: "legacy",
          is_paused: legacy.is_paused ?? 0,
        });
      }
    }

    onSaved?.(payload.id);
    if (editingId && !legacyId) {
      setFormOpen(true);
      return;
    }
    setFormOpen(false);
    setEditingId(null);
    setFormRebuildFromId(null);
  };

  const empty = !creating && !selected && !rebuildFromId;
  const editingPaused = selected?.is_paused === 1;
  const initialRuleForForm = rebuildSource || selected || null;

  return (
    <div
      className="glass-panel"
      style={{
        ...panelShellStyle,
        height: "100%",
        minHeight: 0,
        overflow: formOpen ? "auto" : "hidden",
      }}
    >
      {(showBack || !empty) && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
            flexShrink: 0,
            flexWrap: "wrap",
          }}
        >
          <h2 style={panelTitle}>
            {formRebuildFromId
              ? t("workspace.rebuildTitle")
              : editingId
                ? t("workspace.editTitle")
                : creating || formOpen
                  ? t("workspace.createTitle")
                  : t("title")}
          </h2>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {editingId && selected && (
              <>
                <button
                  type="button"
                  style={btnGhost}
                  onClick={() =>
                    saveSchedule({
                      ...selected,
                      is_paused: selected.is_paused === 1 ? 0 : 1,
                    })
                  }
                >
                  {editingPaused ? t("actions.resume") : t("actions.pause")}
                </button>
                <button
                  type="button"
                  style={btnCancel}
                  onClick={() => {
                    if (
                      !window.confirm(
                        t("workspace.confirmDelete", { name: selected.name }),
                      )
                    ) {
                      return;
                    }
                    deleteSchedule(selected.id, selected);
                    onDeleted?.();
                  }}
                >
                  {t("actions.delete")}
                </button>
              </>
            )}
            {showBack && (
              <button type="button" style={btnGhost} onClick={onClose}>
                {t("actions.backToList")}
              </button>
            )}
            {!showBack && !empty && (
              <button type="button" style={btnGhost} onClick={onClose}>
                {t("actions.clearSelection")}
              </button>
            )}
          </div>
        </div>
      )}

      {formOpen && (
        <ScheduleCreateForm
          key={editingId || formRebuildFromId || "new"}
          initialRule={initialRuleForForm}
          rebuildFromId={formRebuildFromId}
          onSave={handleSave}
          onCancel={() => onClose?.()}
        />
      )}

      {!formOpen && (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <ScheduleMonthCalendar
            schedules={schedules}
            onSelectSchedule={onSelectSchedule}
          />
        </div>
      )}
    </div>
  );
}

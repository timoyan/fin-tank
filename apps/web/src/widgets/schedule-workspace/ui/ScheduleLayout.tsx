import type React from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ScheduleRulesPanel,
  ScheduleWorkspace,
} from "@/features/manage-schedules";
import { useApp } from "@/shared/model/appContext";

/** 排程工作區：桌機左列表右明細；手機 list→detail（對齊共享帳本） */
export default function ScheduleLayout({
  embedInMore = false,
}: {
  /** 手機「更多 → 排程」：外層已有標題列，列表不再重複標題／說明 */
  embedInMore?: boolean;
}) {
  const { t } = useTranslation("schedules");
  const { isMobile } = useApp();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [rebuildFromId, setRebuildFromId] = useState<string | null>(null);

  const showDetail = creating || Boolean(selectedId) || Boolean(rebuildFromId);

  const clearSelection = () => {
    setSelectedId(null);
    setCreating(false);
    setRebuildFromId(null);
  };

  const handleCreateNew = () => {
    setSelectedId(null);
    setRebuildFromId(null);
    setCreating(true);
  };

  const createButton = (
    <button
      type="button"
      className="settings-toolbar-btn primary"
      onClick={handleCreateNew}
      style={{
        borderColor: creating
          ? "var(--ft-border-glow)"
          : "var(--ft-border-subtle)",
        boxShadow: creating ? "var(--ft-glow-cyan)" : undefined,
      }}
    >
      {t("actions.add")}
    </button>
  );

  const list = (
    <ScheduleRulesPanel
      selectedId={selectedId}
      creating={creating}
      rebuildFromId={rebuildFromId}
      hideTitle={embedInMore}
      onSelect={(id) => {
        setCreating(false);
        setRebuildFromId(null);
        setSelectedId(id);
      }}
      onCreateNew={handleCreateNew}
      onSelectLegacy={(id) => {
        setSelectedId(null);
        setCreating(false);
        setRebuildFromId(id);
      }}
      onDismissLegacy={(id) => {
        setRebuildFromId((cur) => (cur === id ? null : cur));
      }}
    />
  );

  const detail = (
    <ScheduleWorkspace
      selectedId={creating || rebuildFromId ? null : selectedId}
      creating={creating}
      rebuildFromId={rebuildFromId}
      onClose={clearSelection}
      onSelectSchedule={(id) => {
        setCreating(false);
        setRebuildFromId(null);
        setSelectedId(id);
      }}
      onSaved={(id) => {
        setCreating(false);
        setRebuildFromId(null);
        setSelectedId(id);
      }}
      onDeleted={() => {
        clearSelection();
      }}
      showBack={isMobile}
    />
  );

  if (isMobile) {
    const wrap: React.CSSProperties = {
      height: "100%",
      minHeight: 0,
      width: "100%",
      display: "flex",
      flexDirection: "column",
      padding: embedInMore ? 0 : "1rem",
      boxSizing: "border-box",
      overflow: "hidden",
    };

    if (!showDetail) {
      return (
        <div className="ft-mobile-scroll" style={wrap}>
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              alignItems: "center",
              marginBottom: "0.75rem",
              flexShrink: 0,
            }}
          >
            {createButton}
          </div>
          <div style={{ flex: 1, minHeight: 0 }}>{list}</div>
        </div>
      );
    }

    return (
      <div style={wrap}>
        <div
          className="ft-mobile-scroll"
          style={{ flex: 1, minHeight: 0, minWidth: 0, overflowY: "auto" }}
        >
          {detail}
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        padding: "1.5rem",
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          alignItems: "center",
          marginBottom: "1rem",
          flexShrink: 0,
        }}
      >
        {createButton}
      </div>
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: "grid",
          gridTemplateColumns: "minmax(300px, 420px) minmax(0, 1fr)",
          gap: "1.25rem",
          overflow: "hidden",
        }}
      >
        <div style={{ minHeight: 0, height: "100%" }}>{list}</div>
        <div style={{ minHeight: 0, height: "100%", minWidth: 0 }}>
          {detail}
        </div>
      </div>
    </div>
  );
}

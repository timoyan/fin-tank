import type React from "react";
import { useMemo, useState } from "react";
import { useShallow } from "zustand/shallow";
import { useMergedLedgerCategoryTemplates } from "@/shared/lib/usePersonalCatalogQuery";
import { useCatalogSessionEnabled } from "@/shared/model/appContext";
import { useFinanceStore } from "@/shared/model/finance/store";
import {
  type LedgerCategoryTemplate,
  newLedgerCategoryTemplateId,
} from "@/shared/model/finance/types";

const inputStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "8px 10px",
  borderRadius: "8px",
  border: "1px solid var(--ft-border-muted)",
  background: "var(--ft-glass-bg)",
  color: "var(--ft-text-secondary)",
  fontSize: "var(--ft-mobile-input-font-size, 0.85rem)",
};

const btnPrimary: React.CSSProperties = {
  padding: "8px 12px",
  borderRadius: "8px",
  border: "none",
  background: "var(--ft-accent-strong)",
  color: "var(--ft-on-rail)",
  cursor: "pointer",
  fontSize: "0.8rem",
  fontWeight: 500,
  minHeight: 36,
};

const btnGhost: React.CSSProperties = {
  padding: "6px 10px",
  borderRadius: "8px",
  border: "1px solid var(--ft-border-muted)",
  background: "transparent",
  color: "var(--ft-text-muted)",
  cursor: "pointer",
  fontSize: "0.75rem",
  minHeight: 36,
};

function newDraftRowId(): string {
  return `dn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function emptyDraft(): {
  name: string;
  rows: Array<{ id: string; name: string }>;
} {
  return { name: "", rows: [{ id: newDraftRowId(), name: "" }] };
}

/** 管理設定 → 共享帳本：帳本科目範本 CRUD */
export function LedgerCategoryTemplatesPanel() {
  const storeTemplates = useFinanceStore(
    useShallow((s) => s.ledgerCategoryTemplates || []),
  );
  const catalogEnabled = useCatalogSessionEnabled();
  const { value: templates } = useMergedLedgerCategoryTemplates(
    storeTemplates,
    catalogEnabled,
  );
  const saveLedgerCategoryTemplate = useFinanceStore(
    (s) => s.saveLedgerCategoryTemplate,
  );
  const deleteLedgerCategoryTemplate = useFinanceStore(
    (s) => s.deleteLedgerCategoryTemplate,
  );

  const active = useMemo(
    () =>
      templates
        .filter((t) => t.is_deleted !== 1)
        .sort((a, b) => a.name.localeCompare(b.name, "zh-Hant")),
    [templates],
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftRows, setDraftRows] = useState<
    Array<{ id: string; name: string }>
  >(() => [{ id: newDraftRowId(), name: "" }]);
  const [msg, setMsg] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const startCreate = () => {
    setCreating(true);
    setEditingId(null);
    const d = emptyDraft();
    setDraftName(d.name);
    setDraftRows(d.rows);
    setMsg(null);
  };

  const startEdit = (t: LedgerCategoryTemplate) => {
    setCreating(false);
    setEditingId(t.id);
    setDraftName(t.name);
    setDraftRows(
      t.names.length
        ? t.names.map((name) => ({ id: newDraftRowId(), name }))
        : [{ id: newDraftRowId(), name: "" }],
    );
    setMsg(null);
  };

  const cancelForm = () => {
    setCreating(false);
    setEditingId(null);
    setDraftName("");
    setDraftRows([{ id: newDraftRowId(), name: "" }]);
    setMsg(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const id = editingId || newLedgerCategoryTemplateId();
    const err = saveLedgerCategoryTemplate({
      id,
      name: draftName,
      names: draftRows.map((r) => r.name),
      is_deleted: 0,
    });
    if (err) {
      setMsg(err);
      return;
    }
    const ok = editingId ? "已更新範本" : "已新增範本";
    setCreating(false);
    setEditingId(null);
    setDraftName("");
    setDraftRows([{ id: newDraftRowId(), name: "" }]);
    setMsg(ok);
  };

  const handleDelete = (t: LedgerCategoryTemplate) => {
    if (
      !window.confirm(`刪除科目範本「${t.name}」？已套用到帳本的科目不會改變。`)
    ) {
      return;
    }
    deleteLedgerCategoryTemplate(t.id);
    if (editingId === t.id) cancelForm();
    setMsg(`已刪除「${t.name}」`);
  };

  const showForm = creating || editingId != null;

  return (
    <div className="settings-section">
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          marginBottom: 10,
        }}
      >
        <h3
          style={{
            margin: 0,
            fontSize: "0.9rem",
            color: "var(--ft-text-secondary)",
            fontWeight: 600,
          }}
        >
          帳本科目範本
        </h3>
        {!showForm ? (
          <button type="button" onClick={startCreate} style={btnPrimary}>
            新增範本
          </button>
        ) : null}
      </div>
      <p
        style={{
          margin: "0 0 12px",
          fontSize: "0.8rem",
          color: "var(--ft-text-muted)",
          lineHeight: 1.45,
        }}
      >
        建立共享帳本時可套用此處的科目清單，免每次重填。
      </p>
      {msg ? (
        <p
          style={{
            margin: "0 0 12px",
            fontSize: "0.75rem",
            color: msg.startsWith("已")
              ? "var(--ft-success)"
              : "var(--ft-danger-text)",
          }}
          role="status"
        >
          {msg}
        </p>
      ) : null}

      {showForm ? (
        <form
          onSubmit={handleSave}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
            padding: 12,
            marginBottom: 14,
            borderRadius: 10,
            border: "1px solid var(--ft-accent-soft)",
            background: "var(--ft-accent-soft)",
          }}
        >
          <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
            範本名稱
            <input
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              style={{ ...inputStyle, marginTop: 4 }}
              aria-label="範本名稱"
              required
            />
          </label>
          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 6,
              }}
            >
              <span
                style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}
              >
                科目（由上到下＝套用順序）
              </span>
              <button
                type="button"
                style={btnGhost}
                onClick={() =>
                  setDraftRows((rows) => [
                    ...rows,
                    { id: newDraftRowId(), name: "" },
                  ])
                }
              >
                加科目
              </button>
            </div>
            <ul
              style={{
                listStyle: "none",
                margin: 0,
                padding: 0,
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              {draftRows.map((row, i) => (
                <li
                  key={row.id}
                  style={{ display: "flex", gap: 6, alignItems: "center" }}
                >
                  <input
                    value={row.name}
                    onChange={(e) => {
                      const next = draftRows.map((r) =>
                        r.id === row.id ? { ...r, name: e.target.value } : r,
                      );
                      setDraftRows(next);
                    }}
                    style={{ ...inputStyle, flex: 1 }}
                    aria-label={`科目 ${i + 1}`}
                  />
                  <button
                    type="button"
                    style={btnGhost}
                    aria-label={`移除科目 ${i + 1}`}
                    disabled={draftRows.length <= 1}
                    onClick={() =>
                      setDraftRows((rows) =>
                        rows.filter((r) => r.id !== row.id),
                      )
                    }
                  >
                    移除
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              onClick={cancelForm}
              style={{ ...btnGhost, flex: 1 }}
            >
              取消
            </button>
            <button type="submit" style={{ ...btnPrimary, flex: 1 }}>
              儲存
            </button>
          </div>
        </form>
      ) : null}

      {active.length === 0 && !showForm ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.85rem",
            color: "var(--ft-text-faint)",
          }}
        >
          尚未建立科目範本。
        </p>
      ) : (
        <ul
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          {active.map((t) => (
            <li
              key={t.id}
              style={{
                display: "flex",
                gap: 8,
                alignItems: "flex-start",
                padding: "10px 12px",
                borderRadius: 10,
                border: "1px solid var(--ft-border-subtle)",
                background: "var(--ft-glass-bg)",
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: "0.85rem",
                    color: "var(--ft-text-secondary)",
                    fontWeight: 500,
                  }}
                >
                  {t.name}
                </div>
                <div
                  style={{
                    marginTop: 4,
                    fontSize: "0.72rem",
                    color: "var(--ft-text-faint)",
                    lineHeight: 1.4,
                  }}
                >
                  {t.names.join("、")}
                </div>
              </div>
              <div
                className="settings-row-actions"
                style={{ display: "flex", gap: 4 }}
              >
                <button
                  type="button"
                  className="ft-btn ft-btn--ghost"
                  onClick={() => startEdit(t)}
                  style={{ ...btnGhost, color: "var(--ft-text-dim)" }}
                >
                  編輯
                </button>
                <button
                  type="button"
                  className="ft-btn ft-btn--ghost"
                  onClick={() => handleDelete(t)}
                  style={{ ...btnGhost, color: "var(--ft-danger-text)" }}
                >
                  刪除
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

import type React from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { LedgerCategory } from "@/shared/model/finance/types";
import { btnGhost, inputStyle } from "./ledgerBooksDrawerStyles";

export type LedgerCategoriesPanelProps = {
  categories: LedgerCategory[];
  newCatName: string;
  setNewCatName: (v: string) => void;
  editingCatId: string | null;
  editingCatName: string;
  setEditingCatId: (id: string | null) => void;
  setEditingCatName: (v: string) => void;
  catMsg: string | null;
  setCatMsg: (v: string | null) => void;
  onAdd: (e: React.FormEvent) => void;
  onRename: (id: string) => void;
  onDelete: (id: string) => void;
  /** 僅擁有者顯示「另存為科目範本」 */
  isOwner?: boolean;
  /** 回傳錯誤字串或 null；names 由呼叫端依面板顯示序收集 */
  onSaveAsTemplate?: (templateName: string) => string | null;
};

/** 帳本科目管理（新增／改名／刪除；owner 可另存為範本） */
export function LedgerCategoriesPanel({
  categories,
  newCatName,
  setNewCatName,
  editingCatId,
  editingCatName,
  setEditingCatId,
  setEditingCatName,
  catMsg,
  setCatMsg,
  onAdd,
  onRename,
  onDelete,
  isOwner = false,
  onSaveAsTemplate,
}: LedgerCategoriesPanelProps) {
  const { t } = useTranslation("share");
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsName, setSaveAsName] = useState("");
  const [catMsgKind, setCatMsgKind] = useState<"success" | "error">("error");

  const handleSaveAs = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveAsTemplate) return;
    const err = onSaveAsTemplate(saveAsName);
    if (err) {
      setCatMsgKind("error");
      setCatMsg(err);
      return;
    }
    setCatMsgKind("success");
    setCatMsg(t("categories.savedAsTemplate"));
    setSaveAsOpen(false);
    setSaveAsName("");
  };

  return (
    <div
      style={{
        padding: "12px",
        borderRadius: "10px",
        border: "1px solid var(--ft-accent-soft)",
        background: "var(--ft-accent-soft)",
        display: "flex",
        flexDirection: "column",
        gap: "10px",
      }}
    >
      <p
        style={{
          margin: 0,
          fontSize: "0.7rem",
          color: "var(--ft-text-muted)",
        }}
      >
        {t("categories.ownerOnlyHint")}
        <span style={{ marginLeft: 6, color: "var(--ft-text-faint)" }}>
          {t("categories.count", { count: categories.length })}
        </span>
      </p>
      <ul
        style={{
          listStyle: "none",
          margin: 0,
          padding: 0,
          display: "flex",
          flexDirection: "column",
          gap: "6px",
        }}
      >
        {categories.length === 0 ? (
          <li style={{ fontSize: "0.75rem", color: "var(--ft-text-faint)" }}>
            {t("categories.empty")}
          </li>
        ) : (
          categories.map((c) => (
            <li
              key={c.id}
              style={{
                display: "flex",
                gap: "6px",
                alignItems: "center",
              }}
            >
              {editingCatId === c.id ? (
                <>
                  <input
                    value={editingCatName}
                    onChange={(e) => setEditingCatName(e.target.value)}
                    style={{ ...inputStyle, flex: 1 }}
                    aria-label={t("categories.categoryNameAria")}
                  />
                  <button
                    type="button"
                    onClick={() => onRename(c.id)}
                    style={{
                      ...btnGhost,
                      color: "var(--ft-success-pale)",
                      borderColor: "var(--ft-accent-soft)",
                    }}
                  >
                    {t("categories.save")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCatId(null);
                      setEditingCatName("");
                    }}
                    style={btnGhost}
                  >
                    {t("categories.cancel")}
                  </button>
                </>
              ) : (
                <>
                  <span
                    style={{
                      flex: 1,
                      fontSize: "0.8rem",
                      color: "var(--ft-text-secondary)",
                    }}
                  >
                    {c.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCatId(c.id);
                      setEditingCatName(c.name);
                      setCatMsg(null);
                    }}
                    style={btnGhost}
                  >
                    {t("categories.rename")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCatMsgKind("error");
                      onDelete(c.id);
                    }}
                    style={{
                      ...btnGhost,
                      color: "var(--ft-danger-pale)",
                      borderColor: "var(--ft-danger-soft)",
                    }}
                  >
                    {t("categories.delete")}
                  </button>
                </>
              )}
            </li>
          ))
        )}
      </ul>
      <form
        onSubmit={onAdd}
        style={{
          display: "flex",
          gap: "6px",
          alignItems: "center",
        }}
      >
        <input
          value={newCatName}
          onChange={(e) => setNewCatName(e.target.value)}
          placeholder={t("categories.newPlaceholder")}
          style={{ ...inputStyle, flex: 1 }}
          aria-label={t("categories.newPlaceholder")}
        />
        <button
          type="submit"
          disabled={!newCatName.trim()}
          style={{
            padding: "8px 12px",
            borderRadius: "6px",
            border: "none",
            background: newCatName.trim()
              ? "var(--ft-accent-strong)"
              : "var(--ft-border-muted)",
            color: newCatName.trim() ? "var(--ft-on-rail)" : "var(--ft-text)",
            cursor: newCatName.trim() ? "pointer" : "not-allowed",
            fontSize: "0.75rem",
            fontWeight: 600,
            whiteSpace: "nowrap",
          }}
        >
          {t("categories.add")}
        </button>
      </form>
      {isOwner && onSaveAsTemplate ? (
        saveAsOpen ? (
          <form
            onSubmit={handleSaveAs}
            style={{ display: "flex", flexDirection: "column", gap: 6 }}
          >
            <input
              value={saveAsName}
              onChange={(e) => setSaveAsName(e.target.value)}
              placeholder={t("categories.templateNamePlaceholder")}
              style={inputStyle}
              aria-label={t("categories.saveAsTemplateNameAria")}
              required
            />
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                style={btnGhost}
                onClick={() => {
                  setSaveAsOpen(false);
                  setSaveAsName("");
                }}
              >
                {t("categories.cancel")}
              </button>
              <button
                type="submit"
                style={{
                  ...btnGhost,
                  color: "var(--ft-accent-text)",
                  borderColor: "var(--ft-accent-border)",
                }}
                disabled={!saveAsName.trim() || categories.length === 0}
              >
                {t("categories.saveTemplate")}
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => {
              setCatMsg(null);
              setSaveAsOpen(true);
            }}
            style={{
              ...btnGhost,
              alignSelf: "flex-start",
              color: "var(--ft-accent-text)",
              borderColor: "var(--ft-accent-border)",
            }}
            disabled={categories.length === 0}
          >
            {t("categories.saveAsTemplate")}
          </button>
        )
      ) : null}
      {catMsg ? (
        <span
          style={{
            fontSize: "0.7rem",
            color:
              catMsgKind === "success"
                ? "var(--ft-success-pale)"
                : "var(--ft-danger-pale)",
          }}
          role="status"
        >
          {catMsg}
        </span>
      ) : null}
    </div>
  );
}

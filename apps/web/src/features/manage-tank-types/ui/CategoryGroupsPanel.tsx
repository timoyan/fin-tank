import type React from "react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import type { CategoryItem } from "@/entities/category";
import { CategoryMigrateDialog } from "@/features/manage-tank-types/ui/CategoryMigrateDialog";
import { useMergedCategoryCatalog } from "@/shared/lib/usePersonalCatalogQuery";
import { useCatalogSessionEnabled } from "@/shared/model/appContext";
import { useFinanceStore } from "@/shared/model/finance/store";
import AppSelect from "@/shared/ui/AppSelect";
import { RowOverflowMenu } from "@/shared/ui/RowOverflowMenu";

type CategoryGroupsPanelProps = {
  embedded?: boolean;
};

export function CategoryGroupsPanel({
  embedded = false,
}: CategoryGroupsPanelProps) {
  const { t } = useTranslation("tanks");
  const {
    storeGroups,
    storeCategories,
    addCategoryGroup,
    renameCategoryGroup,
    deleteCategoryGroup,
    addCategoryItem,
    updateCategoryItem,
    deleteCategoryItem,
    moveCategoryItem,
  } = useFinanceStore(
    useShallow((s) => ({
      storeGroups: s.groups,
      storeCategories: s.categories,
      addCategoryGroup: s.addCategoryGroup,
      renameCategoryGroup: s.renameCategoryGroup,
      deleteCategoryGroup: s.deleteCategoryGroup,
      addCategoryItem: s.addCategoryItem,
      updateCategoryItem: s.updateCategoryItem,
      deleteCategoryItem: s.deleteCategoryItem,
      moveCategoryItem: s.moveCategoryItem,
    })),
  );

  const catalogEnabled = useCatalogSessionEnabled();
  const { value: catalog } = useMergedCategoryCatalog(
    storeGroups,
    storeCategories,
    catalogEnabled,
  );
  const groups = catalog.groups;
  const categories = catalog.categories;

  const [newGroupName, setNewGroupName] = useState("");
  const [newCatName, setNewCatName] = useState("");
  const [newCatType, setNewCatType] = useState<"income" | "expense">("expense");
  const [selectedGroupId, setSelectedGroupId] = useState("");

  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupName, setEditingGroupName] = useState("");
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState("");
  const [migrateCatId, setMigrateCatId] = useState<string | null>(null);

  const activeGroups = groups.filter((g) => g.is_deleted !== 1);
  const activeCategories = categories.filter((c) => c.is_deleted !== 1);

  const selectedGroup =
    activeGroups.find((g) => g.id === selectedGroupId) ??
    activeGroups[0] ??
    null;
  const selectedGroupItems: CategoryItem[] = selectedGroup
    ? activeCategories.filter((c) => c.group_id === selectedGroup.id)
    : [];

  const migrateCategory = migrateCatId
    ? (activeCategories.find((c) => c.id === migrateCatId) ?? null)
    : null;
  const migrateSourceGroup = migrateCategory
    ? (activeGroups.find((g) => g.id === migrateCategory.group_id) ?? null)
    : null;

  useEffect(() => {
    if (!selectedGroupId && activeGroups.length > 0) {
      setSelectedGroupId(activeGroups[0].id);
    }
    if (
      selectedGroupId &&
      activeGroups.length > 0 &&
      !activeGroups.some((g) => g.id === selectedGroupId)
    ) {
      setSelectedGroupId(activeGroups[0].id);
    }
  }, [activeGroups, selectedGroupId]);

  const handleAddGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    const id = `group_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 9)}`;
    addCategoryGroup({
      id,
      name: newGroupName.trim(),
      updated_at: Date.now(),
      is_deleted: 0,
    });
    setNewGroupName("");
    setSelectedGroupId(id);
    setEditingGroupId(null);
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const targetGroupId = selectedGroupId || activeGroups[0]?.id;
    if (!newCatName.trim() || !targetGroupId) return;

    addCategoryItem({
      id: `cat_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 9)}`,
      group_id: targetGroupId,
      name: newCatName.trim(),
      type: newCatType,
      updated_at: Date.now(),
      is_deleted: 0,
    });

    setNewCatName("");
  };

  const startEditGroup = (id: string, name: string) => {
    setEditingGroupId(id);
    setEditingGroupName(name);
  };

  const saveEditGroup = (id: string) => {
    if (editingGroupName.trim()) {
      renameCategoryGroup(id, editingGroupName.trim());
    }
    setEditingGroupId(null);
  };

  const leaveEditCat = () => {
    setEditingCatId(null);
    setEditingCatName("");
    setNewCatType("expense");
  };

  const startEditCat = (
    id: string,
    name: string,
    type: "income" | "expense",
  ) => {
    setEditingCatId(id);
    setEditingCatName(name);
    setNewCatType(type);
  };

  const saveEditCat = (id: string) => {
    const trimmed = editingCatName.trim();
    updateCategoryItem(id, {
      ...(trimmed ? { name: trimmed } : {}),
      type: newCatType,
    });
    leaveEditCat();
  };

  const layoutClass = [
    embedded ? "settings-tab-stack" : "glass-panel",
    "categories-settings-layout",
    embedded ? "categories-settings-layout--fill" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={layoutClass}
      data-testid="categories-settings-layout"
      style={embedded ? undefined : { padding: "1.5rem" }}
    >
      <p className="categories-settings-intro">{t("categories.intro")}</p>

      <div className="categories-settings-body">
        <div
          className="categories-settings-forms"
          data-testid="categories-settings-forms"
        >
          <form
            onSubmit={handleAddGroup}
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "8px",
              alignItems: "center",
            }}
          >
            <label style={{ flex: 1, minWidth: "140px", display: "block" }}>
              <input
                type="text"
                className="ark-input"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder={t("categories.groupPlaceholder")}
                aria-label={t("categories.addGroupAria")}
                required
              />
            </label>
            <button type="submit" className="settings-toolbar-btn primary">
              {t("categories.addGroup")}
            </button>
          </form>

          {activeGroups.length === 0 || !selectedGroup ? (
            <p
              style={{
                margin: 0,
                fontSize: "0.75rem",
                color: "var(--ft-text-faint)",
              }}
            >
              {t("categories.noGroups")}
            </p>
          ) : (
            <div className="settings-group-switcher">
              {editingGroupId === selectedGroup.id ? (
                <>
                  <input
                    type="text"
                    className="ark-input"
                    value={editingGroupName}
                    onChange={(e) => setEditingGroupName(e.target.value)}
                    aria-label={t("categories.groupNameAria")}
                    style={{ flex: 1, minWidth: 0 }}
                    onBlur={() => saveEditGroup(selectedGroup.id)}
                    onKeyDown={(e) =>
                      e.key === "Enter" && saveEditGroup(selectedGroup.id)
                    }
                  />
                  <div className="settings-row-actions">
                    <button
                      type="button"
                      onClick={() => saveEditGroup(selectedGroup.id)}
                      className="settings-toolbar-btn"
                    >
                      {t("categories.save")}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="settings-group-switcher-select">
                    <AppSelect
                      value={selectedGroup.id}
                      onChange={(id) => {
                        setSelectedGroupId(id);
                        setEditingGroupId(null);
                        leaveEditCat();
                      }}
                      options={activeGroups.map((g) => {
                        const n = activeCategories.filter(
                          (c) => c.group_id === g.id,
                        ).length;
                        return {
                          value: g.id,
                          label:
                            n > 0
                              ? t("categories.groupOptionWithCount", {
                                  name: g.name,
                                  count: n,
                                })
                              : g.name,
                        };
                      })}
                      aria-label={t("categories.viewGroupAria")}
                    />
                  </div>
                  <div className="settings-row-actions">
                    <button
                      type="button"
                      onClick={() =>
                        startEditGroup(selectedGroup.id, selectedGroup.name)
                      }
                      className="settings-toolbar-btn"
                    >
                      {t("categories.edit")}
                    </button>
                    <RowOverflowMenu
                      aria-label={t("categories.groupMoreAria", {
                        name: selectedGroup.name,
                      })}
                      items={[
                        {
                          label: t("categories.delete"),
                          onSelect: () => {
                            const childCount = selectedGroupItems.length;
                            const msg =
                              childCount > 0
                                ? t(
                                    "categories.confirmDeleteGroupWithChildren",
                                    {
                                      name: selectedGroup.name,
                                      count: childCount,
                                    },
                                  )
                                : t("categories.confirmDeleteGroup", {
                                    name: selectedGroup.name,
                                  });
                            if (confirm(msg)) {
                              deleteCategoryGroup(selectedGroup.id);
                              setEditingGroupId(null);
                            }
                          },
                        },
                      ]}
                    />
                  </div>
                </>
              )}
            </div>
          )}

          <form
            onSubmit={handleAddCategory}
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "8px",
              alignItems: "flex-end",
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "4px",
                fontSize: "0.7rem",
                color: "var(--ft-text-muted)",
                minWidth: 0,
              }}
            >
              <span>{t("categories.type")}</span>
              <AppSelect
                value={newCatType}
                onChange={(v) => setNewCatType(v as "income" | "expense")}
                aria-label={t("categories.typeAria")}
                options={[
                  { value: "expense", label: t("categories.expense") },
                  { value: "income", label: t("categories.income") },
                ]}
              />
            </div>
            <label
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "4px",
                fontSize: "0.7rem",
                color: "var(--ft-text-muted)",
                minWidth: "120px",
                flex: 1,
              }}
            >
              {t("categories.nameLabel")}
              <input
                type="text"
                className="ark-input"
                value={editingCatId ? editingCatName : newCatName}
                onChange={(e) => {
                  if (editingCatId) setEditingCatName(e.target.value);
                  else setNewCatName(e.target.value);
                }}
                required={!editingCatId}
                disabled={!selectedGroupId && !editingCatId}
                aria-label={
                  editingCatId
                    ? t("categories.editNameAria")
                    : t("categories.nameLabel")
                }
              />
            </label>
            {editingCatId ? (
              <div className="funding-form-actions">
                <button
                  type="button"
                  className="settings-toolbar-btn primary"
                  onClick={() => saveEditCat(editingCatId)}
                >
                  {t("categories.saveCategory")}
                </button>
                <button
                  type="button"
                  className="settings-toolbar-btn cancel"
                  onClick={() => leaveEditCat()}
                >
                  {t("categories.cancel")}
                </button>
              </div>
            ) : (
              <button
                type="submit"
                className="settings-toolbar-btn primary"
                disabled={!selectedGroupId}
              >
                {t("categories.addCategory")}
              </button>
            )}
          </form>
        </div>

        <div
          className="categories-settings-list"
          data-testid="categories-settings-list"
        >
          <div
            style={{
              fontSize: "0.8rem",
              color: "var(--ft-text-dim)",
              fontWeight: 600,
            }}
          >
            {selectedGroup
              ? t("categories.listTitleWithGroup", {
                  name: selectedGroup.name,
                })
              : t("categories.listTitle")}
          </div>
          <div className="categories-settings-list-scroll settings-group-card">
            {!selectedGroup ? (
              <span
                style={{
                  fontSize: "0.72rem",
                  color: "var(--ft-text-faint)",
                  padding: "10px 12px",
                  display: "block",
                }}
              >
                {t("categories.selectGroupPrompt")}
              </span>
            ) : selectedGroupItems.length === 0 ? (
              <span
                style={{
                  fontSize: "0.72rem",
                  color: "var(--ft-text-faint)",
                  padding: "10px 12px",
                  display: "block",
                }}
              >
                {t("categories.emptyGroup")}
              </span>
            ) : (
              <div className="settings-cat-list">
                {selectedGroupItems.map((item) => (
                  <div key={item.id} className="settings-cat-row">
                    <div className="settings-row-main">
                      <span
                        className={`settings-type-dot ${item.type}`}
                        title={
                          item.type === "income"
                            ? t("categories.income")
                            : t("categories.expense")
                        }
                      />
                      <span className="funding-row-label">{item.name}</span>
                    </div>
                    <div className="settings-row-actions">
                      <button
                        type="button"
                        onClick={() =>
                          startEditCat(item.id, item.name, item.type)
                        }
                        className="settings-toolbar-btn"
                      >
                        {t("categories.edit")}
                      </button>
                      <RowOverflowMenu
                        aria-label={t("categories.itemMoreAria", {
                          name: item.name,
                        })}
                        items={[
                          {
                            label: t("categories.migrate"),
                            onSelect: () => setMigrateCatId(item.id),
                          },
                          {
                            label: t("categories.delete"),
                            onSelect: () => {
                              if (
                                confirm(
                                  t("categories.confirmDeleteItem", {
                                    name: item.name,
                                  }),
                                )
                              )
                                deleteCategoryItem(item.id);
                            },
                          },
                        ]}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {migrateCategory && migrateSourceGroup ? (
        <CategoryMigrateDialog
          category={migrateCategory}
          sourceGroup={migrateSourceGroup}
          groups={groups}
          onClose={() => setMigrateCatId(null)}
          onConfirm={(targetGroupId) => {
            const result = moveCategoryItem(migrateCategory.id, targetGroupId);
            if (result.ok) {
              setSelectedGroupId(targetGroupId);
              setEditingCatId(null);
            }
            return result.ok
              ? { ok: true }
              : { ok: false, reason: result.reason };
          }}
        />
      ) : null}
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import {
  listLegalMigrateTargets,
  type MoveCategoryRejectReason,
  moveCategoryRejectMessage,
} from "@/shared/model/finance/categoryMigrate";
import type { CategoryGroup, CategoryItem } from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { OverlayDialogSurface } from "@/shared/ui/OverlayDialogSurface";

type Props = {
  category: CategoryItem;
  sourceGroup: CategoryGroup;
  groups: CategoryGroup[];
  onConfirm: (
    targetGroupId: string,
  ) => { ok: true } | { ok: false; reason: MoveCategoryRejectReason };
  onClose: () => void;
};

export function CategoryMigrateDialog({
  category,
  sourceGroup,
  groups,
  onConfirm,
  onClose,
}: Props) {
  const targets = useMemo(
    () => listLegalMigrateTargets(groups, sourceGroup.id),
    [groups, sourceGroup.id],
  );
  const [targetId, setTargetId] = useState(targets[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTargetId(targets[0]?.id ?? "");
    setError(null);
  }, [targets]);

  const noTarget = targets.length === 0;

  return (
    <div
      className="category-migrate-dialog"
      data-testid="category-migrate-dialog"
    >
      <button
        type="button"
        aria-hidden
        tabIndex={-1}
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          border: 0,
          padding: 0,
          margin: 0,
          background: "transparent",
          cursor: "default",
        }}
      />
      <OverlayDialogSurface
        onClose={onClose}
        labelledBy="category-migrate-title"
        className="category-migrate-dialog__panel"
      >
        <h3
          id="category-migrate-title"
          className="category-migrate-dialog__title"
        >
          遷移分類
        </h3>
        <p className="category-migrate-dialog__meta">
          科目「{category.name}」目前在「{sourceGroup.name}
          」。選擇目標分類後確認；既有流水仍指向同一科目。
        </p>
        {noTarget ? (
          <p className="category-migrate-dialog__error" role="alert">
            {moveCategoryRejectMessage("no_target")}
          </p>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 4,
              fontSize: "0.7rem",
              color: "var(--ft-text-muted)",
            }}
            data-testid="category-migrate-target"
          >
            <span>目標分類</span>
            <AppSelect
              value={targetId}
              onChange={setTargetId}
              options={targets.map((g) => ({ value: g.id, label: g.name }))}
              aria-label="目標分類"
            />
          </div>
        )}
        {error ? (
          <p className="category-migrate-dialog__error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="category-migrate-dialog__actions">
          <button
            type="button"
            className="settings-toolbar-btn cancel"
            onClick={onClose}
          >
            取消
          </button>
          <button
            type="button"
            className="settings-toolbar-btn primary"
            data-testid="category-migrate-confirm"
            disabled={noTarget || !targetId}
            onClick={() => {
              if (!targetId) return;
              const result = onConfirm(targetId);
              if (!result.ok) {
                setError(moveCategoryRejectMessage(result.reason));
                return;
              }
              onClose();
            }}
          >
            確認遷移
          </button>
        </div>
      </OverlayDialogSurface>
    </div>
  );
}

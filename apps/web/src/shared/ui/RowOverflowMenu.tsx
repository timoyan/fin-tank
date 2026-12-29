import { useEffect, useId, useRef, useState } from "react";
import { cx, ftBtn, settingsToolbarBtn } from "@/shared/ui/panda";

export type RowOverflowMenuItem = {
  label: string;
  onSelect: () => void;
};

type Props = {
  items: RowOverflowMenuItem[];
  "aria-label"?: string;
  testId?: string;
};

export function RowOverflowMenu({
  items,
  "aria-label": ariaLabel = "更多操作",
  testId = "row-overflow-menu",
}: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="funding-overflow-menu" ref={rootRef}>
      <button
        type="button"
        className={ftBtn({ visual: "menu", icon: true })}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={ariaLabel}
        data-testid={testId}
        onClick={() => setOpen((v) => !v)}
      >
        ⋯
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          className="funding-overflow-menu__panel"
          aria-label={ariaLabel}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={cx(
                settingsToolbarBtn(),
                "funding-overflow-menu__item",
              )}
              onClick={() => {
                // 選單項目會卸下。先把焦點放回觸發鈕，對話框才記得到該回哪裡。
                const trigger = rootRef.current?.querySelector("button");
                if (trigger instanceof HTMLElement) trigger.focus();
                setOpen(false);
                item.onSelect();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

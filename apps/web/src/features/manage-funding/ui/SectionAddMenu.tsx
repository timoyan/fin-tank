import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { cx, settingsToolbarBtn } from "@/shared/ui/panda";

export type SectionAddMenuItem = {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
};

type Props = {
  items: SectionAddMenuItem[];
  "aria-label"?: string;
  testId?: string;
  triggerLabel?: string;
};

export function SectionAddMenu({
  items,
  "aria-label": ariaLabelProp,
  testId = "funding-section-add",
  triggerLabel: triggerLabelProp,
}: Props) {
  const { t } = useTranslation("tanks");
  const ariaLabel = ariaLabelProp ?? t("funding.add");
  const triggerLabel = triggerLabelProp ?? t("funding.add");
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
    <div className="funding-add-menu" ref={rootRef}>
      <button
        type="button"
        className={settingsToolbarBtn({ tone: "primary" })}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={ariaLabel}
        data-testid={testId}
        onClick={() => setOpen((v) => !v)}
      >
        {triggerLabel}
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          className="funding-add-menu__panel"
          aria-label={ariaLabel}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={cx(settingsToolbarBtn(), "funding-add-menu__item")}
              disabled={item.disabled}
              aria-disabled={item.disabled || undefined}
              onClick={() => {
                if (item.disabled) return;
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

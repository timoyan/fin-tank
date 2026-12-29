import type { CSSProperties, ReactNode } from "react";
import { useOverlayFocus } from "./useOverlayFocus";

/**
 * 只在對話框開啟時掛上。負責把焦點移入、攔住 Tab、讓 Escape 關閉。
 */
export function OverlayDialogSurface({
  onClose,
  label,
  labelledBy,
  className,
  style,
  children,
}: {
  onClose: () => void;
  label?: string;
  labelledBy?: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const ref = useOverlayFocus(true, onClose);
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      aria-labelledby={labelledBy}
      tabIndex={-1}
      className={className}
      style={style}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      {children}
    </div>
  );
}

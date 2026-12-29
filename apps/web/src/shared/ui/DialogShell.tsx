import type { CSSProperties, ReactNode } from "react";
import { createPortal } from "react-dom";
import { useOverlayFocus } from "./useOverlayFocus";

export type DialogShellLayer = "overlay" | "drawer" | "dialog" | "portal";
export type DialogShellVariant = "center" | "sheet";

const LAYER_Z: Record<DialogShellLayer, string> = {
  overlay: "var(--ft-z-overlay)",
  drawer: "var(--ft-z-drawer)",
  dialog: "var(--ft-z-dialog)",
  portal: "var(--ft-z-portal)",
};

export type DialogShellProps = {
  /** When false, renders nothing. Default true (parent may unmount instead). */
  open?: boolean;
  onClose?: () => void;
  /** Click backdrop to close when `onClose` is set. Default true. */
  closeOnBackdrop?: boolean;
  layer?: DialogShellLayer;
  /** `sheet` is reserved; this feature only mounts `center` callers. */
  variant?: DialogShellVariant;
  ariaLabel?: string;
  children: ReactNode;
  /** Extra styles on the content panel (center card). */
  contentStyle?: CSSProperties;
  contentClassName?: string;
};

/**
 * Portal backdrop + content shell. Uses `--ft-z-*` for stacking.
 * Escape closes when `onClose` is provided.
 */
export function DialogShell({
  open = true,
  onClose,
  closeOnBackdrop = true,
  layer = "dialog",
  variant = "center",
  ariaLabel,
  children,
  contentStyle,
  contentClassName,
}: DialogShellProps) {
  const canClose = Boolean(onClose);
  const panelRef = useOverlayFocus(
    open && typeof document !== "undefined",
    canClose ? onClose : undefined,
  );

  if (!open || typeof document === "undefined") return null;

  const onBackdropClick = () => {
    if (canClose && closeOnBackdrop) onClose?.();
  };

  const backdropStyle: CSSProperties =
    variant === "sheet"
      ? {
          position: "fixed",
          inset: 0,
          background: "var(--ft-overlay-scrim)",
          zIndex: LAYER_Z[layer],
        }
      : {
          position: "fixed",
          inset: 0,
          background: "var(--ft-overlay-scrim)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "1rem",
          zIndex: LAYER_Z[layer],
        };

  const panelStyle: CSSProperties =
    variant === "sheet"
      ? {
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          maxHeight: "90vh",
          overflow: "auto",
          ...contentStyle,
        }
      : {
          width: "100%",
          maxHeight: "90vh",
          overflow: "auto",
          ...contentStyle,
        };

  return createPortal(
    // biome-ignore lint/a11y/noStaticElementInteractions: backdrop dismiss
    <div role="presentation" style={backdropStyle} onClick={onBackdropClick}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        tabIndex={-1}
        className={contentClassName}
        style={panelStyle}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

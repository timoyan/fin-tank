import { useEffect, useRef } from "react";

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

function isShown(el: HTMLElement): boolean {
  if (!el.isConnected || el.hidden) return false;
  if (el.closest("[hidden], [aria-hidden='true']")) return false;
  const style = getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden") return false;
  // 有版面時，包在 display:none 裡的控件沒有盒子，瀏覽器也不會把焦點送進去。
  // jsdom 沒有版面，body 本身也沒有盒子，這時不要用空盒子判斷。
  if (
    document.body.getClientRects().length > 0 &&
    el.getClientRects().length === 0
  ) {
    return false;
  }
  return true;
}

function listFocusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => isShown(el) && el.getAttribute("aria-hidden") !== "true",
  );
}

function topDialog(): HTMLElement | null {
  const nodes = document.querySelectorAll<HTMLElement>(
    '[role="dialog"][aria-modal="true"]',
  );
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const node = nodes[i];
    if (node && isShown(node)) return node;
  }
  return null;
}

/**
 * 開啟時把焦點移進對話框，Tab 留在裡面，Escape 關閉，關閉後回到原控件。
 * 監聽 document：焦點若還在開啟按鈕上，遮罩自己的 keydown 收不到。
 */
export function useOverlayFocus(open: boolean, onClose?: () => void) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const root = containerRef.current;
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    if (root) {
      if (!root.hasAttribute("tabindex")) root.tabIndex = -1;
      root.focus();
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const current = containerRef.current;
      if (!current || topDialog() !== current) return;

      if (event.key === "Escape") {
        if (!onCloseRef.current) return;
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key !== "Tab") return;
      const items = listFocusable(current);
      if (items.length === 0) {
        event.preventDefault();
        current.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (
          active === first ||
          active === current ||
          !current.contains(active)
        ) {
          event.preventDefault();
          last?.focus();
        }
        return;
      }
      if (active === last || active === current || !current.contains(active)) {
        event.preventDefault();
        first?.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      if (previous && document.contains(previous)) {
        previous.focus({ focusVisible: true });
      }
    };
  }, [open]);

  return containerRef;
}

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

const POPOVER_WIDTH = 280;
const POPOVER_HEIGHT_ESTIMATE = 320;
const VIEWPORT_PADDING = 8;
const GAP = 6;

export interface PopoverPosition {
  top: number;
  left: number;
}

/**
 * Manages open state, fixed viewport positioning, outside click, and Escape handling
 * for desktop DateField / MonthField popovers.
 */
export function useDatePickerPopover() {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<PopoverPosition>({ top: 0, left: 0 });

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor || typeof window === "undefined") return;
    const rect = anchor.getBoundingClientRect();
    const height = popoverRef.current?.offsetHeight || POPOVER_HEIGHT_ESTIMATE;
    const spaceBelow = window.innerHeight - rect.bottom;
    const flipAbove =
      spaceBelow < height + VIEWPORT_PADDING &&
      rect.top > height + VIEWPORT_PADDING;
    const rawTop = flipAbove ? rect.top - height - GAP : rect.bottom + GAP;
    const top = Math.max(
      VIEWPORT_PADDING,
      Math.min(
        rawTop,
        Math.max(
          VIEWPORT_PADDING,
          window.innerHeight - height - VIEWPORT_PADDING,
        ),
      ),
    );
    const maxLeft = Math.max(
      VIEWPORT_PADDING,
      window.innerWidth - (POPOVER_WIDTH + VIEWPORT_PADDING),
    );
    const left = Math.min(Math.max(VIEWPORT_PADDING, rect.left), maxLeft);
    setPos({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (anchorRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };

    const handleReposition = () => {
      updatePosition();
    };

    document.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [open, updatePosition]);

  return { open, setOpen, anchorRef, popoverRef, pos, updatePosition };
}

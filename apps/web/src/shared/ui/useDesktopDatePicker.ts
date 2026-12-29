import { useEffect, useState } from "react";

const DESKTOP_POINTER_QUERY = "(pointer: fine)";

function readMatches(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(DESKTOP_POINTER_QUERY).matches
  );
}

/**
 * Returns `true` when the primary input device has a fine pointer (desktop mouse/trackpad).
 * Touch/mobile devices (`pointer: coarse`) and jsdom defaults return `false`, keeping native pickers.
 */
export function useDesktopDatePicker(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(readMatches);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mq = window.matchMedia(DESKTOP_POINTER_QUERY);
    setIsDesktop(mq.matches);
    const handler = (event: MediaQueryListEvent) => {
      setIsDesktop(event.matches);
    };
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", handler);
      return () => mq.removeEventListener("change", handler);
    }
    if (typeof mq.addListener === "function") {
      mq.addListener(handler);
      return () => mq.removeListener(handler);
    }
    return undefined;
  }, []);

  return isDesktop;
}

import { useCallback, useEffect, useState } from "react";

export const RAIL_AUTO_COLLAPSE_QUERY = "(max-width: 1023px)";

function getInitialCompact(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia === "function") {
    return window.matchMedia(RAIL_AUTO_COLLAPSE_QUERY).matches;
  }
  return window.innerWidth < 1024;
}

export function useCollapsibleRail() {
  const [collapsed, setCollapsed] = useState<boolean>(getInitialCompact);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (typeof window.matchMedia === "function") {
      const mql = window.matchMedia(RAIL_AUTO_COLLAPSE_QUERY);
      const onChange = (e: MediaQueryListEvent) => {
        setCollapsed(e.matches);
      };

      if (typeof mql.addEventListener === "function") {
        mql.addEventListener("change", onChange);
        return () => mql.removeEventListener("change", onChange);
      }

      if (typeof mql.addListener === "function") {
        mql.addListener(onChange);
        return () => mql.removeListener(onChange);
      }
      return;
    }

    let prevCompact = getInitialCompact();
    const onResize = () => {
      const nextCompact = window.innerWidth < 1024;
      if (nextCompact !== prevCompact) {
        prevCompact = nextCompact;
        setCollapsed(nextCompact);
      }
    };

    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const toggle = useCallback(() => {
    setCollapsed((prev) => !prev);
  }, []);

  return { collapsed, toggle };
}

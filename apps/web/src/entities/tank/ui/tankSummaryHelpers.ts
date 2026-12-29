import { useEffect, useState } from "react";
import {
  AMOUNTS_VISIBLE_KEY,
  displayMoney,
  readAmountsVisible,
} from "@/shared/lib/displayMoney";
import { currencyCode } from "@/shared/lib/formatMoney";

export { AMOUNTS_VISIBLE_KEY, displayMoney, readAmountsVisible };

export function writeAmountsVisible(visible: boolean): void {
  try {
    localStorage.setItem(AMOUNTS_VISIBLE_KEY, visible ? "1" : "0");
  } catch {
    /* ignore quota / private mode */
  }
}

export function useIsNarrow() {
  const [narrow, setNarrow] = useState(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return false;
    }
    return window.matchMedia("(max-width: 767px)").matches;
  });
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = () => setNarrow(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return narrow;
}

export function balanceColor(balance: number): string {
  if (balance < 0) return "var(--ft-danger-rose)";
  if (balance > 0) return "var(--ft-success)";
  return "var(--ft-text-faint)";
}

export { currencyCode };

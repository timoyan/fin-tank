import { useEffect, useState } from "react";
import { AMOUNTS_VISIBLE_KEY, readAmountsVisible } from "./displayMoney";

export function useAmountsVisible(): boolean {
  const [amountsVisible, setAmountsVisible] = useState(readAmountsVisible);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === AMOUNTS_VISIBLE_KEY) {
        setAmountsVisible(readAmountsVisible());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return amountsVisible;
}

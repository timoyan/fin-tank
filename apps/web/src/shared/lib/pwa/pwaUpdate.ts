import { useSyncExternalStore } from "react";

type PwaUpdateListener = () => void;

let needRefreshState = false;
let updateSwFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
const listeners = new Set<PwaUpdateListener>();

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

export function setNeedRefresh(val: boolean) {
  needRefreshState = val;
  emitChange();
}

export function setUpdateSwFn(fn: (reloadPage?: boolean) => Promise<void>) {
  updateSwFn = fn;
}

export async function triggerPwaUpdate(reloadPage = true) {
  try {
    if (updateSwFn) {
      await updateSwFn(reloadPage);
    }
  } catch (err) {
    console.warn("[PWA] updateServiceWorker error, falling back:", err);
  }

  // Fallback direct postMessage to waiting service worker if available
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: "SKIP_WAITING" });
      }
    } catch {
      // ignore
    }
  }

  // In iOS PWA or prompt mode, ensure page reload completes after a short yield
  if (reloadPage && typeof window !== "undefined") {
    // If controlling event doesn't trigger reload immediately, guarantee reload
    setTimeout(() => {
      if (typeof window !== "undefined") {
        window.location.reload();
      }
    }, 150);
  }
}

export function usePwaUpdate() {
  const needRefresh = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    () => needRefreshState,
    () => false,
  );

  return {
    needRefresh,
    updateServiceWorker: triggerPwaUpdate,
  };
}

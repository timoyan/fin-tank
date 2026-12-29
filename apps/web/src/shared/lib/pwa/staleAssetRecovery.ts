const RECOVER_KEY = "ft-stale-asset-recover";

/** sessionStorage：本分頁已嘗試過一次強制復原，避免無限重整 */
export function hasAttemptedStaleAssetRecover(): boolean {
  try {
    return sessionStorage.getItem(RECOVER_KEY) === "1";
  } catch {
    return false;
  }
}

export function markStaleAssetRecoverAttempted(): void {
  try {
    sessionStorage.setItem(RECOVER_KEY, "1");
  } catch {
    /* private mode／禁用 storage 時略過 */
  }
}

/** 成功開機後清掉標記，之後部署仍可再復原一次 */
export function clearStaleAssetRecoverAttempt(): void {
  try {
    sessionStorage.removeItem(RECOVER_KEY);
  } catch {
    /* ignore */
  }
}

export async function unregisterServiceWorkersAndCaches(): Promise<void> {
  if ("serviceWorker" in navigator) {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
  }
  if ("caches" in window) {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
  }
}

/**
 * 偵測到過期 PWA／hash 資源載入失敗時：清 SW＋Cache，重整一次。
 * （index.html 內聯腳本負責「連 main 都載不進來」的情況）
 */
export function installStaleAssetRecovery(): void {
  const recover = () => {
    if (hasAttemptedStaleAssetRecover()) return;
    markStaleAssetRecoverAttempted();
    void unregisterServiceWorkersAndCaches().finally(() => {
      const u = new URL(window.location.href);
      u.searchParams.set("_sw", String(Date.now()));
      window.location.replace(u.toString());
    });
  };

  window.addEventListener("vite:preloadError", ((event: Event) => {
    event.preventDefault();
    recover();
  }) as EventListener);

  // 動態 import／chunk 失敗有時只出現在 unhandledrejection
  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    const msg =
      typeof reason === "string"
        ? reason
        : reason instanceof Error
          ? reason.message
          : "";
    if (
      /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(
        msg,
      )
    ) {
      event.preventDefault();
      recover();
    }
  });
}

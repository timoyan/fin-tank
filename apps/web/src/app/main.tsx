/// <reference types="vite-plugin-pwa/client" />

import { registerSW } from "virtual:pwa-register";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsAdapter } from "nuqs/adapters/react-router/v7";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { I18nextProvider } from "react-i18next";
import { BrowserRouter } from "react-router-dom";
import App from "@/app/App";
import { AppErrorBoundary } from "@/app/AppErrorBoundary";
import { prefetchMe } from "@/shared/auth/authApi";
import { i18n, initI18n } from "@/shared/i18n";
import { installIosKeyboardViewportFix } from "@/shared/lib/iosKeyboardViewportFix";
import { setNeedRefresh, setUpdateSwFn } from "@/shared/lib/pwa/pwaUpdate";
import {
  clearStaleAssetRecoverAttempt,
  installStaleAssetRecovery,
} from "@/shared/lib/pwa/staleAssetRecovery";
import { installWebVitalsDebug } from "@/shared/lib/webVitalsDebug";
import { applyTheme, getStoredTheme } from "@/shared/theme";
import "styled-system/styles.css";
import "@/index.css";

applyTheme(getStoredTheme(), { persistLocal: false });
installStaleAssetRecovery();
installIosKeyboardViewportFix();
installWebVitalsDebug();
/** App 模組已執行＝入口 JS 可用；清掉內聯復原旗標 */
clearStaleAssetRecoverAttempt();
// Side-effect assignment so Rollup cannot tree-shake (CDN poison bypass).
(window as Window & { __FT_ASSET_BUST?: string }).__FT_ASSET_BUST =
  "2026-08-05a";

/** 復原重整留下的 cache-bust query，避免污染可分享 URL */
(() => {
  const u = new URL(window.location.href);
  if (!u.searchParams.has("_sw")) return;
  u.searchParams.delete("_sw");
  const next = `${u.pathname}${u.search}${u.hash}`;
  window.history.replaceState(null, "", next);
})();

/** 發佈後主動檢查 SW；新版本可用時觸發 onNeedRefresh 供使用者手動更新 */
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    setNeedRefresh(true);
  },
  onNeedReload() {
    window.location.reload();
  },
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    const ping = () => {
      void registration.update();
    };
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") ping();
    });
    window.addEventListener("online", ping);
    window.setInterval(ping, 30 * 60 * 1000);
  },
});
setUpdateSwFn(updateSW);

/**
 * Cache-first personal reads: data stays fresh until explicit invalidate
 * (sync settle after WS dirty / write / focus sync — see useClientSyncRhythm).
 * Mount／tab／focus alone must not refetch.
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: Number.POSITIVE_INFINITY,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      retry: 1,
    },
  },
});

const container = document.getElementById("root");
if (container) {
  const root = createRoot(container);
  void prefetchMe();
  void initI18n()
    .catch(() => undefined)
    .finally(() => {
      root.render(
        <StrictMode>
          <I18nextProvider i18n={i18n}>
            <QueryClientProvider client={queryClient}>
              <BrowserRouter>
                <NuqsAdapter>
                  <AppErrorBoundary>
                    <App />
                  </AppErrorBoundary>
                </NuqsAdapter>
              </BrowserRouter>
            </QueryClientProvider>
          </I18nextProvider>
        </StrictMode>,
      );
    });
}

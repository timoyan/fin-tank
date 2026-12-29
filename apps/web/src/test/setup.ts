import "@testing-library/jest-dom/vitest";
import { initReactI18next } from "react-i18next";
import { beforeEach } from "vitest";
import { i18n } from "@/shared/i18n";
import enAuth from "@/shared/i18n/locales/en/auth.json";
import enCommon from "@/shared/i18n/locales/en/common.json";
import enShell from "@/shared/i18n/locales/en/shell.json";
import zhTwAuth from "@/shared/i18n/locales/zh-TW/auth.json";
import zhTwCommon from "@/shared/i18n/locales/zh-TW/common.json";
import zhTwShell from "@/shared/i18n/locales/zh-TW/shell.json";
import {
  clearPersonalBootSyncArm,
  setPersonalReadsReady,
} from "@/shared/lib/personalReadsGate";

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    lng: "zh-TW",
    fallbackLng: "en",
    defaultNS: "common",
    ns: ["common", "auth", "shell"],
    initAsync: false,
    resources: {
      en: { common: enCommon, auth: enAuth, shell: enShell },
      "zh-TW": { common: zhTwCommon, auth: zhTwAuth, shell: zhTwShell },
    },
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  });
}

beforeEach(async () => {
  clearPersonalBootSyncArm();
  setPersonalReadsReady(true);
  if (i18n.language !== "zh-TW") {
    await i18n.changeLanguage("zh-TW");
  }
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.lang = "zh-TW";
  }
});

/** jsdom 未實作 matchMedia；供 useIsNarrow 等 hook 使用 */
if (typeof window !== "undefined" && typeof window.matchMedia !== "function") {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

/** jsdom 未實作 ResizeObserver；Ark／Floating UI 下拉定位需要 */
if (typeof globalThis.ResizeObserver === "undefined") {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver =
    ResizeObserverStub as unknown as typeof ResizeObserver;
}

/** jsdom Element.scrollTo 不完整；Ark Select 開啟清單會呼叫 */
if (typeof Element !== "undefined" && !Element.prototype.scrollTo) {
  Element.prototype.scrollTo = function scrollTo() {};
}

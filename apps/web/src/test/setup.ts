import "@testing-library/jest-dom/vitest";
import { initReactI18next } from "react-i18next";
import { beforeEach } from "vitest";
import { resetAuthSessionListenersForTests } from "@/shared/auth/sessionEvents";
import { i18n } from "@/shared/i18n";
import enAuth from "@/shared/i18n/locales/en/auth.json";
import enChat from "@/shared/i18n/locales/en/chat.json";
import enCommon from "@/shared/i18n/locales/en/common.json";
import enDashboard from "@/shared/i18n/locales/en/dashboard.json";
import enLedger from "@/shared/i18n/locales/en/ledger.json";
import enLoans from "@/shared/i18n/locales/en/loans.json";
import enOauth from "@/shared/i18n/locales/en/oauth.json";
import enPortfolio from "@/shared/i18n/locales/en/portfolio.json";
import enPortfolioBooks from "@/shared/i18n/locales/en/portfolioBooks.json";
import enReport from "@/shared/i18n/locales/en/report.json";
import enRetirement from "@/shared/i18n/locales/en/retirement.json";
import enSchedules from "@/shared/i18n/locales/en/schedules.json";
import enShare from "@/shared/i18n/locales/en/share.json";
import enShell from "@/shared/i18n/locales/en/shell.json";
import enTanks from "@/shared/i18n/locales/en/tanks.json";
import enTools from "@/shared/i18n/locales/en/tools.json";
import zhTwAuth from "@/shared/i18n/locales/zh-TW/auth.json";
import zhTwChat from "@/shared/i18n/locales/zh-TW/chat.json";
import zhTwCommon from "@/shared/i18n/locales/zh-TW/common.json";
import zhTwDashboard from "@/shared/i18n/locales/zh-TW/dashboard.json";
import zhTwLedger from "@/shared/i18n/locales/zh-TW/ledger.json";
import zhTwLoans from "@/shared/i18n/locales/zh-TW/loans.json";
import zhTwOauth from "@/shared/i18n/locales/zh-TW/oauth.json";
import zhTwPortfolio from "@/shared/i18n/locales/zh-TW/portfolio.json";
import zhTwPortfolioBooks from "@/shared/i18n/locales/zh-TW/portfolioBooks.json";
import zhTwReport from "@/shared/i18n/locales/zh-TW/report.json";
import zhTwRetirement from "@/shared/i18n/locales/zh-TW/retirement.json";
import zhTwSchedules from "@/shared/i18n/locales/zh-TW/schedules.json";
import zhTwShare from "@/shared/i18n/locales/zh-TW/share.json";
import zhTwShell from "@/shared/i18n/locales/zh-TW/shell.json";
import zhTwTanks from "@/shared/i18n/locales/zh-TW/tanks.json";
import zhTwTools from "@/shared/i18n/locales/zh-TW/tools.json";
import {
  clearPersonalBootSyncArm,
  setPersonalReadsReady,
} from "@/shared/lib/personalReadsGate";

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    lng: "zh-TW",
    fallbackLng: "en",
    defaultNS: "common",
    ns: [
      "common",
      "auth",
      "shell",
      "dashboard",
      "ledger",
      "tanks",
      "report",
      "portfolio",
      "loans",
      "schedules",
      "retirement",
      "tools",
      "share",
      "portfolioBooks",
      "chat",
      "oauth",
    ],
    initAsync: false,
    resources: {
      en: {
        common: enCommon,
        auth: enAuth,
        shell: enShell,
        dashboard: enDashboard,
        ledger: enLedger,
        tanks: enTanks,
        report: enReport,
        portfolio: enPortfolio,
        loans: enLoans,
        schedules: enSchedules,
        retirement: enRetirement,
        tools: enTools,
        share: enShare,
        portfolioBooks: enPortfolioBooks,
        chat: enChat,
        oauth: enOauth,
      },
      "zh-TW": {
        common: zhTwCommon,
        auth: zhTwAuth,
        shell: zhTwShell,
        dashboard: zhTwDashboard,
        ledger: zhTwLedger,
        tanks: zhTwTanks,
        report: zhTwReport,
        portfolio: zhTwPortfolio,
        loans: zhTwLoans,
        schedules: zhTwSchedules,
        retirement: zhTwRetirement,
        tools: zhTwTools,
        share: zhTwShare,
        portfolioBooks: zhTwPortfolioBooks,
        chat: zhTwChat,
        oauth: zhTwOauth,
      },
    },
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  });
}

beforeEach(async () => {
  resetAuthSessionListenersForTests();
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

import { initReactI18next } from "react-i18next";
import { beforeEach } from "vitest";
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
  clearPersonalBootSyncArm();
  setPersonalReadsReady(true);
  if (i18n.language !== "zh-TW") {
    await i18n.changeLanguage("zh-TW");
  }
});

if (typeof globalThis.localStorage === "undefined") {
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
  globalThis.localStorage = storage;
}

if (typeof globalThis.sessionStorage === "undefined") {
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
  globalThis.sessionStorage = storage;
}

if (typeof globalThis.window === "undefined") {
  // Polyfill window for zustand persist & web storage in node environment
  // @ts-expect-error lightweight Node polyfill for zustand persist
  globalThis.window = globalThis;
}

import {
  type Options,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
  useQueryStates,
} from "nuqs";

const openOpts: Options = { history: "push", scroll: false };
const closeOpts: Options = { history: "replace", scroll: false };
/** 共享選取／新增：不堆 history */
const shareOpts: Options = { history: "replace", scroll: false };
const tabOpts: Options = { history: "replace", scroll: false };

/** 殼層／主區覆蓋層（單一 `drawer` key；一次只開一個） */
export const UI_DRAWERS = ["rates", "settings", "report"] as const;
export type UiDrawer = (typeof UI_DRAWERS)[number];
export const drawerParser = parseAsStringLiteral(UI_DRAWERS);

export const SETTINGS_TABS = [
  "tanks",
  "password",
  "categories",
  "ledgers",
  "invites",
  "agents",
  "data",
  "general",
] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];
export const settingsTabParser = parseAsStringLiteral(SETTINGS_TABS);

/** 個人手機 segment URL 值；UI 收成流水｜帳戶 */
export const PERSONAL_TABS = ["tx", "tanks", "loans", "invest"] as const;
export type PersonalTab = (typeof PERSONAL_TABS)[number];
export const personalTabParser = parseAsStringLiteral(PERSONAL_TABS);

export type PersonalView = "tx" | "accounts";

/** URL tab → 窄螢幕個人畫面（流水｜帳戶） */
export function personalViewFromTab(
  tab: string | null | undefined,
): PersonalView {
  if (
    tab === "tanks" ||
    tab === "loans" ||
    tab === "invest" ||
    tab === "portfolio"
  ) {
    return "accounts";
  }
  return "tx";
}

export const shareNewParser = parseAsStringLiteral(["1"] as const);
export const SHARE_TABS = ["ledgers", "portfolio"] as const;
export type ShareTab = (typeof SHARE_TABS)[number];
export const shareTabParser = parseAsStringLiteral(SHARE_TABS);
export const shareNewBookParser = parseAsStringLiteral(["1"] as const);

/** 更多手機分頁 URL 值；預設為 account */
export const MORE_TABS = [
  "account",
  "schedule",
  "retirement",
  "settings",
  "rates",
] as const;
export type MoreTab = (typeof MORE_TABS)[number];
export const moreTabParser = parseAsStringLiteral(MORE_TABS);

/** 全域殼層 UI 鍵（任一工作區 path 可保留） */
export const GLOBAL_UI_QUERY_KEYS = ["drawer", "settingsTab"] as const;

/** 首頁 page 綁定動作鍵 */
export const DASHBOARD_ACTIONS = ["record"] as const;
export type DashboardAction = (typeof DASHBOARD_ACTIONS)[number];
export const DASHBOARD_UI_QUERY_KEYS = ["action"] as const;

/** 個人 page 綁定鍵 */
export const PERSONAL_UI_QUERY_KEYS = ["tab", "loan", "tx"] as const;

/** 共享 page 綁定鍵 */
export const SHARE_UI_QUERY_KEYS = [
  "shareTab",
  "ledger",
  "new",
  "book",
  "newBook",
] as const;

/** 更多 page 綁定鍵 */
export const MORE_UI_QUERY_KEYS = ["tab"] as const;

/** 邀請相鄰流程鍵（accept 前保留、不當作 page UI） */
export const ADJACENT_INVITE_QUERY_KEYS = ["invite", "bookInvite"] as const;

/** 所有已知 page 綁定 UI 鍵（不含全域／邀請） */
export const PAGE_BOUND_UI_QUERY_KEYS = [
  ...DASHBOARD_UI_QUERY_KEYS,
  ...PERSONAL_UI_QUERY_KEYS,
  ...SHARE_UI_QUERY_KEYS,
  ...MORE_UI_QUERY_KEYS,
] as const;

/** 讀寫 `?drawer=`；開 push、關 replace；關時清 `settingsTab` */
export function useUiDrawer() {
  const [{ drawer, settingsTab }, setUi] = useQueryStates({
    drawer: drawerParser,
    settingsTab: settingsTabParser,
  });

  const openDrawer = (next: UiDrawer) =>
    setUi(
      next === "settings"
        ? // Default 「帳戶」 (most used). 「密碼」 is the next tab, not the landing tab.
          { drawer: next, settingsTab: settingsTab ?? "tanks" }
        : { drawer: next },
      openOpts,
    );

  const closeDrawer = () =>
    setUi({ drawer: null, settingsTab: null }, closeOpts);

  const setSettingsTab = (tab: SettingsTab) =>
    setUi({ settingsTab: tab }, tabOpts);

  return {
    drawer,
    settingsTab,
    openDrawer,
    closeDrawer,
    setSettingsTab,
  } as const;
}

/** `/share`：`?shareTab=`／`?ledger=`／`?new=1`／`?book=`／`?newBook=1` */
export function useShareSelection() {
  const [
    { shareTab, ledger, new: creatingFlag, book, newBook: newBookFlag },
    setShare,
  ] = useQueryStates({
    shareTab: shareTabParser,
    ledger: parseAsString,
    new: shareNewParser,
    book: parseAsString,
    newBook: shareNewBookParser,
  });

  const creating = creatingFlag === "1";
  const creatingBook = newBookFlag === "1";
  // book／newBook 暗示投資簿分頁（與 urlPageUi canonicalize 一致；URL 由 App sync 補 shareTab）
  const activeShareTab: ShareTab =
    shareTab === "portfolio" || book || creatingBook ? "portfolio" : "ledgers";

  const setShareTab = (tab: ShareTab) => {
    if (tab === "portfolio") {
      setShare({ shareTab: "portfolio", ledger: null, new: null }, shareOpts);
    } else {
      setShare({ shareTab: "ledgers", book: null, newBook: null }, shareOpts);
    }
  };

  const setSelection = (id: string | null) => {
    if (id)
      setShare({ ledger: id, new: null, book: null, newBook: null }, shareOpts);
    else setShare({ ledger: null, new: null }, shareOpts);
  };

  const setBookSelection = (id: string | null) => {
    if (id)
      setShare({ book: id, newBook: null, ledger: null, new: null }, shareOpts);
    else setShare({ book: null, newBook: null }, shareOpts);
  };

  const startCreateBook = () =>
    setShare({ newBook: "1", book: null, ledger: null, new: null }, shareOpts);

  const startCreate = () =>
    setShare({ new: "1", ledger: null, book: null, newBook: null }, shareOpts);

  return {
    shareTab: activeShareTab,
    setShareTab,
    ledgerId: creating ? null : ledger,
    creating,
    setSelection,
    startCreate,
    bookId: creatingBook ? null : book,
    creatingBook,
    setBookSelection,
    startCreateBook,
  } as const;
}

/** `/personal?tab=`；無 key 視為流水；舊 `portfolio` → invest */
export function usePersonalTab() {
  const [tab, setTab] = useQueryState("tab", parseAsString);
  const personalTab: PersonalTab =
    tab === "invest" || tab === "portfolio"
      ? "invest"
      : tab === "tanks" || tab === "loans"
        ? tab
        : "tx";
  const personalView = personalViewFromTab(personalTab);
  const setPersonalTab = (next: PersonalTab) =>
    setTab(next === "tx" ? null : next, tabOpts);
  const setPersonalView = (next: PersonalView) => {
    if (next === "tx") {
      setTab(null, tabOpts);
      return;
    }
    setTab("tanks", tabOpts);
  };
  return {
    personalTab,
    personalView,
    setPersonalTab,
    setPersonalView,
  } as const;
}

/** `/personal?tx=`；開啟流水修正抽屜；開 push、關 replace */
export function usePersonalTxEdit() {
  const [{ tx }, setUi] = useQueryStates({
    tx: parseAsString,
    loan: parseAsString,
    tab: parseAsString,
  });

  const openTxEdit = (id: string) =>
    setUi({ tx: id, loan: null, tab: null }, openOpts);

  const closeTxEdit = () => setUi({ tx: null }, closeOpts);

  return {
    txId: tx,
    openTxEdit,
    closeTxEdit,
    openHistory: openOpts.history,
  } as const;
}

/** `/personal?loan=`；選取貸款（同頁詳情）；開 push、關 replace */
export function usePersonalLoanDetail() {
  const [{ loan }, setUi] = useQueryStates({
    loan: parseAsString,
    tab: parseAsString,
  });

  const openLoanDetail = (id: string) =>
    setUi({ loan: id, tab: "loans" }, openOpts);

  const closeLoanDetail = () => setUi({ loan: null }, closeOpts);

  return {
    loanId: loan,
    openLoanDetail,
    closeLoanDetail,
    /** 供測試／文件：開啟用 push */
    openHistory: openOpts.history,
  } as const;
}

/** `/more?tab=`；無 key 視為帳號（account）；切離設定時清理 `settingsTab` */
export function useMoreTab() {
  const [{ tab }, setUi] = useQueryStates({
    tab: parseAsString,
    settingsTab: settingsTabParser,
  });
  const moreTab: MoreTab =
    tab && (MORE_TABS as readonly string[]).includes(tab)
      ? (tab as MoreTab)
      : "account";

  const setMoreTab = (next: MoreTab) => {
    if (next === "settings") {
      setUi({ tab: "settings" }, tabOpts);
    } else {
      setUi(
        { tab: next === "account" ? null : next, settingsTab: null },
        tabOpts,
      );
    }
  };

  return {
    moreTab,
    setMoreTab,
  } as const;
}

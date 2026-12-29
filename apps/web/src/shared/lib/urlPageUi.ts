/**
 * path＝page；query＝該 page UI（＋全域殼層／邀請相鄰鍵）。
 * 契約：specs/005-fix-share-deeplink/contracts/url-ui-matrix.md
 */
import {
  ADJACENT_INVITE_QUERY_KEYS,
  DASHBOARD_ACTIONS,
  DASHBOARD_UI_QUERY_KEYS,
  GLOBAL_UI_QUERY_KEYS,
  MORE_TABS,
  MORE_UI_QUERY_KEYS,
  PAGE_BOUND_UI_QUERY_KEYS,
  PERSONAL_UI_QUERY_KEYS,
  SHARE_UI_QUERY_KEYS,
} from "@/shared/lib/uiQuery";

const GLOBAL_SET = new Set<string>(GLOBAL_UI_QUERY_KEYS);
const ADJACENT_SET = new Set<string>(ADJACENT_INVITE_QUERY_KEYS);
const DASHBOARD_SET = new Set<string>(DASHBOARD_UI_QUERY_KEYS);
const PERSONAL_SET = new Set<string>(PERSONAL_UI_QUERY_KEYS);
const SHARE_SET = new Set<string>(SHARE_UI_QUERY_KEYS);
const MORE_SET = new Set<string>(MORE_UI_QUERY_KEYS);
const PAGE_BOUND_SET = new Set<string>(PAGE_BOUND_UI_QUERY_KEYS);

export function allowedPageBoundKeysForPath(pathname: string): Set<string> {
  if (
    pathname === "/" ||
    pathname === "/dashboard" ||
    pathname.endsWith("/dashboard")
  ) {
    return new Set(DASHBOARD_SET);
  }
  if (pathname === "/personal" || pathname.endsWith("/personal")) {
    return new Set(PERSONAL_SET);
  }
  if (pathname === "/share" || pathname.endsWith("/share")) {
    return new Set(SHARE_SET);
  }
  if (pathname === "/more" || pathname.endsWith("/more")) {
    return new Set(MORE_SET);
  }
  // /schedule 及其他：無 page 綁定鍵
  return new Set();
}

function normalizeSearchInput(search: string): string {
  if (!search || search === "?") return "";
  return search.startsWith("?") ? search.slice(1) : search;
}

/** 輸出與 React Router `location.search` 同形：空或 `?a=b` */
export function formatSearch(params: URLSearchParams): string {
  const q = params.toString();
  return q ? `?${q}` : "";
}

/**
 * 刪除不屬於當前 path 的 page 綁定鍵。
 * 保留全域殼層與邀請相鄰鍵。不改 path。
 */
export function sanitizeSearchForPath(
  pathname: string,
  search: string,
): string {
  const allowed = allowedPageBoundKeysForPath(pathname);
  const params = new URLSearchParams(normalizeSearchInput(search));
  const toDelete: string[] = [];
  for (const key of params.keys()) {
    if (GLOBAL_SET.has(key) || ADJACENT_SET.has(key)) continue;
    if (!PAGE_BOUND_SET.has(key)) continue; // 未知鍵保留（避免誤傷）
    if (!allowed.has(key)) toDelete.push(key);
  }
  for (const key of toDelete) params.delete(key);
  return formatSearch(params);
}

/**
 * 僅在當前 path 合法鍵上補齊／互斥。永不改 path。
 * 假設呼叫前已 sanitize（或輸入已無外來 page 鍵）。
 */
export function canonicalizeSearchForPath(
  pathname: string,
  search: string,
): string {
  const params = new URLSearchParams(normalizeSearchInput(search));
  const isShare = pathname === "/share" || pathname.endsWith("/share");
  const isPersonal = pathname === "/personal" || pathname.endsWith("/personal");

  if (isPersonal) {
    const txEdit = params.get("tx");
    if (txEdit) {
      params.delete("loan");
      params.delete("tab");
    }
    const tab = params.get("tab");
    if (tab === "portfolio") {
      params.set("tab", "invest");
    }
    if (params.get("loan")) {
      params.set("tab", "loans");
    }
    return formatSearch(params);
  }

  const isDashboard =
    pathname === "/" ||
    pathname === "/dashboard" ||
    pathname.endsWith("/dashboard");
  if (isDashboard) {
    const action = params.get("action");
    if (
      action !== null &&
      !(DASHBOARD_ACTIONS as readonly string[]).includes(action)
    ) {
      params.delete("action");
    }
    return formatSearch(params);
  }

  const isMore = pathname === "/more" || pathname.endsWith("/more");
  if (isMore) {
    const tab = params.get("tab");
    if (tab && !(MORE_TABS as readonly string[]).includes(tab)) {
      params.delete("tab");
    }
    const resolvedTab = params.get("tab") || "account";
    if (resolvedTab !== "settings") {
      params.delete("settingsTab");
    }
    return formatSearch(params);
  }

  if (!isShare) {
    return formatSearch(params);
  }

  const book = params.get("book");
  const newBook = params.get("newBook");
  const ledger = params.get("ledger");
  const creating = params.get("new");
  const hasPortfolioIntent = Boolean(book) || newBook === "1";
  const hasLedgerIntent = Boolean(ledger) || creating === "1";

  if (hasPortfolioIntent) {
    params.set("shareTab", "portfolio");
    params.delete("ledger");
    params.delete("new");
  } else if (hasLedgerIntent) {
    params.set("shareTab", "ledgers");
    params.delete("book");
    params.delete("newBook");
  }

  return formatSearch(params);
}

/** sanitize 後再 canonicalize；回傳最終 search（含 `?` 或空） */
export function normalizeSearchForPath(
  pathname: string,
  search: string,
): string {
  return canonicalizeSearchForPath(
    pathname,
    sanitizeSearchForPath(pathname, search),
  );
}

export type PathSearch = { pathname: string; search: string };

function pathOf(pathname: string): string {
  if (!pathname) return "/";
  return pathname.startsWith("/") ? pathname : `/${pathname}`;
}

/** `?tx=` 僅屬 `/personal`；其他 path 保留 search 導正（replace，由 useUrlPageUiSync 執行）。 */
export function mapTxEditDeepLink(
  pathname: string,
  search: string,
): PathSearch {
  const params = new URLSearchParams(normalizeSearchInput(search));
  const tx = params.get("tx");
  if (!tx) {
    return { pathname: pathOf(pathname), search: formatSearch(params) };
  }
  const isPersonal = pathname === "/personal" || pathname.endsWith("/personal");
  if (isPersonal) {
    return { pathname: pathOf(pathname), search: formatSearch(params) };
  }
  return { pathname: "/personal", search: formatSearch(params) };
}

/**
 * 窄螢幕把 /schedule、/settings 與 drawer=settings|rates 收到 /more?tab=...；
 * 寬螢幕把 /more?tab=... 映回桌機 path。設定佔 /settings，不再用右側 drawer。idempotent。
 */
export function mapLocationForViewport(
  isMobile: boolean,
  pathname: string,
  search: string,
): PathSearch {
  const path = pathOf(pathname);
  const params = new URLSearchParams(normalizeSearchInput(search));
  const drawer = params.get("drawer");

  if (isMobile) {
    if (path === "/settings" || drawer === "settings") {
      params.delete("drawer");
      params.set("tab", "settings");
      return { pathname: "/more", search: formatSearch(params) };
    }
    if (drawer === "rates") {
      params.delete("drawer");
      params.set("tab", "rates");
      return { pathname: "/more", search: formatSearch(params) };
    }
    if (path === "/schedule") {
      params.set("tab", "schedule");
      return { pathname: "/more", search: formatSearch(params) };
    }
    if (path === "/retirement") {
      params.set("tab", "retirement");
      return { pathname: "/more", search: formatSearch(params) };
    }
    return { pathname: path, search: formatSearch(params) };
  }

  if (path === "/more") {
    const tab = params.get("tab");
    params.delete("tab");
    if (tab !== "settings") {
      params.delete("settingsTab");
    }
    if (tab === "schedule") {
      return { pathname: "/schedule", search: formatSearch(params) };
    }
    if (tab === "retirement") {
      return { pathname: "/retirement", search: formatSearch(params) };
    }
    if (tab === "settings") {
      return { pathname: "/settings", search: formatSearch(params) };
    }
    if (tab === "rates") {
      params.set("drawer", "rates");
      return { pathname: "/dashboard", search: formatSearch(params) };
    }
    return { pathname: "/dashboard", search: formatSearch(params) };
  }

  if (drawer === "settings") {
    params.delete("drawer");
    params.delete("tab");
    return { pathname: "/settings", search: formatSearch(params) };
  }

  return { pathname: path, search: formatSearch(params) };
}

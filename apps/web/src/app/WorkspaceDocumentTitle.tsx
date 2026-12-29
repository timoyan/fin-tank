import { useLocation } from "react-router-dom";

const DESKS = [
  ["/dashboard", "總覽"],
  ["/personal", "個人"],
  ["/share", "共享"],
  ["/schedule", "排程"],
  ["/retirement", "退休"],
  ["/settings", "設定"],
] as const;

/** 登入後依工作區改 document title，格式對齊登入頁的「登入 - Fin Tank」。 */
export function workspaceDocumentTitle(
  pathname: string,
  search: string,
): string | null {
  const path =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;
  for (const [prefix, label] of DESKS) {
    if (path === prefix || path.startsWith(`${prefix}/`)) {
      return `${label} - Fin Tank`;
    }
  }
  if (path === "/more" || path.startsWith("/more/")) {
    const tab = new URLSearchParams(
      search.startsWith("?") ? search.slice(1) : search,
    ).get("tab");
    if (tab === "schedule") return "排程 - Fin Tank";
    if (tab === "retirement") return "退休 - Fin Tank";
    if (tab === "settings") return "設定 - Fin Tank";
    if (tab === "rates") return "匯率表 - Fin Tank";
    return "更多 - Fin Tank";
  }
  return null;
}

export function WorkspaceDocumentTitle() {
  const { pathname, search } = useLocation();
  const title = workspaceDocumentTitle(pathname, search);
  if (!title) return null;
  return <title>{title}</title>;
}

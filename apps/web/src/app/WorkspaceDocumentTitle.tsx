import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { i18n } from "@/shared/i18n";

const DESKS = [
  ["/dashboard", "documentTitle.dashboard"],
  ["/personal", "documentTitle.personal"],
  ["/share", "documentTitle.share"],
  ["/schedule", "documentTitle.schedule"],
  ["/retirement", "documentTitle.retirement"],
  ["/settings", "documentTitle.settings"],
] as const;

/** 登入後依工作區改 document title，格式對齊登入頁的「登入 - Fin Tank」。 */
export function workspaceDocumentTitle(
  pathname: string,
  search: string,
): string | null {
  const formatTitle = (key: string) =>
    i18n.t("documentTitle.format", {
      ns: "shell",
      label: i18n.t(key, { ns: "shell" }),
    });

  const path =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;
  for (const [prefix, key] of DESKS) {
    if (path === prefix || path.startsWith(`${prefix}/`)) {
      return formatTitle(key);
    }
  }
  if (path === "/more" || path.startsWith("/more/")) {
    const tab = new URLSearchParams(
      search.startsWith("?") ? search.slice(1) : search,
    ).get("tab");
    if (tab === "schedule") return formatTitle("documentTitle.schedule");
    if (tab === "retirement") return formatTitle("documentTitle.retirement");
    if (tab === "settings") return formatTitle("documentTitle.settings");
    if (tab === "rates") return formatTitle("documentTitle.rates");
    return formatTitle("documentTitle.more");
  }
  return null;
}

export function WorkspaceDocumentTitle() {
  const { i18n: i18nInstance } = useTranslation("shell");
  void i18nInstance.language;
  const { pathname, search } = useLocation();
  const title = workspaceDocumentTitle(pathname, search);
  if (!title) return null;
  return <title>{title}</title>;
}

import { i18n } from "@/shared/i18n";

/** 投資簿成員角色顯示 */
export function portfolioMemberRoleLabel(role: string): string {
  if (role === "owner") return i18n.t("portfolioBooks:members.roleOwner");
  if (role === "editor") return i18n.t("portfolioBooks:members.roleEditor");
  return i18n.t("portfolioBooks:members.roleViewer");
}

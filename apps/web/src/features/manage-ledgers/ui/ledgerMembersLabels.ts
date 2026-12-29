import { i18n } from "@/shared/i18n";

/** 成員角色顯示 */
export function memberRoleLabel(role: string): string {
  if (role === "owner") return i18n.t("share:members.roleOwner");
  if (role === "editor") return i18n.t("share:members.roleEditor");
  return i18n.t("share:members.roleViewer");
}

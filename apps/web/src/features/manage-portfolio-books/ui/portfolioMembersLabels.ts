/** 投資簿成員角色顯示 */
export function portfolioMemberRoleLabel(role: string): string {
  if (role === "owner") return "擁有者";
  if (role === "editor") return "編輯";
  return "唯讀";
}

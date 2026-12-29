import { getActiveLocale, i18n } from "@/shared/i18n";

export const CAPABILITY_LABELS: Record<string, string> = {
  "personal.read": "讀取個人帳務",
  "personal.tx.write": "新增個人交易",
  "personal.tx.update": "修改個人交易",
  "personal.categories.write": "新增個人科目／群組",
  "ledger.read": "讀取共享帳本",
  "ledger.expense.write": "新增共享帳本支出",
  "portfolio.read": "讀取投資組合",
  "shared.write": "修改共享資料",
  "shared.invite.manage": "管理共享邀請",
  "account.session": "管理帳號登入狀態",
  "account.export": "匯出帳號資料",
  "agent.grant.manage": "管理外部代理授權",
};

export const DENY_REASON_LABELS: Record<string, string> = {
  principal_not_allowed: "此連線身份不允許執行此操作",
  missing_capability: "授權範圍未包含此權限",
  not_owner: "僅擁有者可執行此操作",
  not_member: "非此共享資源成員",
  container_closed: "共享帳本或投資簿已關閉",
  sharing_paused: "已暫停共享",
  forbidden_role: "目前角色權限不足",
  external_agent_disabled: "已停用外部代理存取",
  resource_constrained: "超出此授權限縮的資源範圍",
};

export const PRINCIPAL_KIND_LABELS: Record<string, string> = {
  user_session: "使用者登入連線",
  oauth_grant: "外部代理授權",
  invite_token: "邀請連結",
  internal: "系統排程",
};

export const RESOURCE_TYPE_LABELS: Record<string, string> = {
  personal: "個人水箱",
  ledger: "共享帳本",
  portfolio_book: "共享投資簿",
  account: "帳號設定",
  capability_only: "功能操作",
};

export function capabilityLabel(capability: string): string {
  const key = `oauth:audit.capabilities.${capability}`;
  return i18n.exists(key) ? i18n.t(key) : capability;
}

export function denyReasonLabel(reason: string): string {
  const key = `oauth:audit.denyReasons.${reason}`;
  return i18n.exists(key) ? i18n.t(key) : reason;
}

export function principalKindLabel(kind: string): string {
  const key = `oauth:audit.principalKinds.${kind}`;
  return i18n.exists(key) ? i18n.t(key) : kind;
}

export function resourceTypeLabel(resourceType: string): string {
  const key = `oauth:audit.resourceTypes.${resourceType}`;
  return i18n.exists(key) ? i18n.t(key) : resourceType;
}

export function formatAuditTime(ms: number): string {
  try {
    return new Date(ms).toLocaleString(getActiveLocale(), { hour12: false });
  } catch {
    return String(ms);
  }
}

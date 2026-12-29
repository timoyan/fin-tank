import { useCallback, useEffect, useRef, useState } from "react";
import {
  type AuthAuditEventItem,
  fetchAuditEvents,
} from "@/shared/auth/sessionOpsApi";
import { formatDateTime } from "../lib/formatDateTime";

const EVENT_LABELS: Record<string, string> = {
  sign_in_password: "密碼登入",
  sign_in_passkey: "Passkey 登入",
  sign_in_oidc: "第三方帳號登入",
  sign_out: "登出",
  session_revoke: "撤銷單一裝置",
  session_revoke_others: "登出其他裝置",
  step_up_password: "密碼重新驗證",
  step_up_passkey: "Passkey 重新驗證",
  step_up_oidc: "第三方帳號重新驗證",
  password_add: "新增密碼",
  password_change: "變更密碼",
  password_reset: "重設密碼",
  passkey_add: "新增 Passkey",
  passkey_delete: "刪除 Passkey",
  oidc_link: "連結第三方帳號",
  oidc_unlink: "解除第三方帳號連結",
  oidc_collision_link: "確認衝突連結第三方帳號",
  oidc_takeover: "第三方帳號接管驗證",
  email_change_request: "申請變更信箱",
  email_change_confirm: "完成變更信箱",
  oauth_revoke_all_grants: "撤銷全部 AI/MCP Agent 授權",
};

function summarizeMetadata(metadata: Record<string, string | number>): string {
  const parts: string[] = [];
  if (typeof metadata.provider === "string" && metadata.provider) {
    parts.push(metadata.provider);
  }
  if (typeof metadata.passkey_name === "string" && metadata.passkey_name) {
    parts.push(metadata.passkey_name);
  }
  if (typeof metadata.revoked_count === "number") {
    parts.push(`影響 ${metadata.revoked_count} 筆`);
  }
  if (
    typeof metadata.new_email_domain === "string" &&
    metadata.new_email_domain
  ) {
    parts.push(`網域：${metadata.new_email_domain}`);
  }
  if (typeof metadata.reason === "string" && metadata.reason) {
    parts.push(metadata.reason);
  }
  return parts.join(" · ");
}

export type SecurityAuditLogProps = {
  embedded?: boolean;
};

export function SecurityAuditLog({
  embedded = false,
}: SecurityAuditLogProps = {}) {
  const mountedRef = useRef(true);
  const [events, setEvents] = useState<AuthAuditEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const list = await fetchAuditEvents();
      if (!mountedRef.current) return;
      setEvents(list);
      setError(null);
    } catch {
      if (!mountedRef.current) return;
      setError("無法載入安全活動紀錄。");
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void refresh();
    return () => {
      mountedRef.current = false;
    };
  }, [refresh]);

  return (
    <section
      data-testid="security-audit-log"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        ...(embedded
          ? null
          : {
              maxWidth: 560,
              paddingTop: "16px",
              borderTop: "1px solid var(--ft-border-subtle)",
            }),
      }}
    >
      <div>
        <h3
          style={{
            margin: 0,
            fontSize: "0.95rem",
            fontWeight: 600,
            color: "var(--ft-text)",
          }}
        >
          安全活動紀錄
        </h3>
        <p
          style={{
            margin: "6px 0 0",
            fontSize: "0.8rem",
            color: "var(--ft-text-muted)",
            lineHeight: 1.45,
          }}
        >
          顯示最近 50 筆登入、驗證與憑證異動紀錄（不含密碼或權杖等機密資訊）。
        </p>
      </div>

      {error ? (
        <p
          role="alert"
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color: "var(--ft-danger-pale)",
          }}
        >
          {error}
        </p>
      ) : null}

      {loading ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color: "var(--ft-text-faint)",
          }}
        >
          載入中…
        </p>
      ) : events.length === 0 ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color: "var(--ft-text-faint)",
          }}
        >
          尚無安全活動紀錄。
        </p>
      ) : (
        <ul className="settings-security-audit-scroll">
          {events.map((event) => {
            const label = EVENT_LABELS[event.event_type] ?? event.event_type;
            const detail = summarizeMetadata(event.metadata);
            const isSuccess = event.outcome === "success";
            return (
              <li
                key={event.id}
                data-testid={`audit-event-${event.id}`}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "4px",
                  padding: "10px 12px",
                  borderRadius: "var(--ft-radius-md)",
                  border: "1px solid var(--ft-border-subtle)",
                  background: "var(--ft-glass-bg)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                    flexWrap: "wrap",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <span
                      style={{
                        fontWeight: 600,
                        fontSize: "0.85rem",
                        color: "var(--ft-text)",
                      }}
                    >
                      {label}
                    </span>
                    <span
                      style={{
                        fontSize: "0.7rem",
                        padding: "1px 6px",
                        borderRadius: "var(--ft-radius-sm)",
                        background: isSuccess
                          ? "var(--ft-success-soft, var(--ft-accent-soft))"
                          : "var(--ft-danger-soft)",
                        color: isSuccess
                          ? "var(--ft-success)"
                          : "var(--ft-danger-pale)",
                        fontWeight: 600,
                      }}
                    >
                      {isSuccess ? "成功" : "失敗"}
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: "0.72rem",
                      color: "var(--ft-text-faint)",
                    }}
                  >
                    {formatDateTime(event.created_at)}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: "0.75rem",
                    color: "var(--ft-text-muted)",
                    wordBreak: "break-word",
                  }}
                >
                  {event.device_summary || "未知裝置"}
                  {detail ? ` · ${detail}` : ""}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

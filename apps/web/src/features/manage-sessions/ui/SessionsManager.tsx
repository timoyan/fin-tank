import { useCallback, useEffect, useRef, useState } from "react";
import {
  type ActiveSessionItem,
  fetchActiveSessions,
  revokeOtherSessions,
  revokeSession,
} from "@/shared/auth/sessionOpsApi";
import { panelBtnCancel } from "@/shared/ui/panelControlStyles";
import { formatDateTime } from "../lib/formatDateTime";

type Feedback = {
  kind: "status" | "error";
  text: string;
};

export type SessionsManagerProps = {
  embedded?: boolean;
};

export function SessionsManager({
  embedded = false,
}: SessionsManagerProps = {}) {
  const mountedRef = useRef(true);
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const refresh = useCallback(async () => {
    try {
      const list = await fetchActiveSessions();
      if (!mountedRef.current) return;
      setSessions(list);
    } catch {
      if (!mountedRef.current) return;
      setFeedback({ kind: "error", text: "無法載入裝置與登入工作階段。" });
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

  const otherCount = sessions.filter((s) => !s.is_current).length;

  const handleRevoke = async (session: ActiveSessionItem) => {
    if (busyId || session.is_current) return;
    setBusyId(session.id);
    setFeedback(null);
    try {
      await revokeSession(session.id);
      if (!mountedRef.current) return;
      setSessions((prev) => prev.filter((item) => item.id !== session.id));
      setFeedback({ kind: "status", text: "已撤銷該裝置的登入狀態。" });
    } catch {
      if (!mountedRef.current) return;
      setFeedback({ kind: "error", text: "撤銷失敗，請稍後再試。" });
    } finally {
      if (mountedRef.current) setBusyId(null);
    }
  };

  const handleRevokeOthers = async () => {
    if (busyId || otherCount === 0) return;
    setBusyId("others");
    setFeedback(null);
    try {
      const res = await revokeOtherSessions();
      if (!mountedRef.current) return;
      setSessions((prev) => prev.filter((item) => item.is_current));
      setFeedback({
        kind: "status",
        text: `已登出其他 ${res.revoked_count} 個裝置。`,
      });
    } catch {
      if (!mountedRef.current) return;
      setFeedback({ kind: "error", text: "登出其他裝置失敗，請稍後再試。" });
    } finally {
      if (mountedRef.current) setBusyId(null);
    }
  };

  return (
    <section
      data-testid="sessions-manager"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        ...(embedded
          ? null
          : {
              maxWidth: 520,
              paddingTop: "16px",
              borderTop: "1px solid var(--ft-border-subtle)",
            }),
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: "12px",
          flexWrap: "wrap",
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
            裝置與登入工作階段
          </h3>
          <p
            style={{
              margin: "6px 0 0",
              fontSize: "0.8rem",
              color: "var(--ft-text-muted)",
              lineHeight: 1.45,
            }}
          >
            檢視目前已登入的裝置，可隨時撤銷不明裝置或登出其他所有裝置。
          </p>
        </div>

        {otherCount > 0 ? (
          <button
            type="button"
            className="ft-btn"
            data-testid="revoke-other-sessions-btn"
            disabled={busyId !== null}
            onClick={() => void handleRevokeOthers()}
            style={{ minHeight: 40 }}
          >
            {busyId === "others" ? "登出中…" : "登出其他裝置"}
          </button>
        ) : null}
      </div>

      {feedback ? (
        <p
          role={feedback.kind === "error" ? "alert" : "status"}
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color:
              feedback.kind === "error"
                ? "var(--ft-danger-pale)"
                : "var(--ft-success)",
          }}
        >
          {feedback.text}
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
      ) : sessions.length === 0 ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color: "var(--ft-text-faint)",
          }}
        >
          目前沒有使用中的工作階段。
        </p>
      ) : (
        <ul className="settings-security-scroll-list">
          {sessions.map((session) => (
            <li
              key={session.id}
              data-testid={`session-item-${session.id}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                padding: "10px 12px",
                borderRadius: "var(--ft-radius-md)",
                border: session.is_current
                  ? "1px solid var(--ft-accent-soft)"
                  : "1px solid var(--ft-border-subtle)",
                background: "var(--ft-glass-bg)",
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    flexWrap: "wrap",
                  }}
                >
                  <span
                    style={{
                      fontWeight: 600,
                      fontSize: "0.85rem",
                      color: "var(--ft-text)",
                      wordBreak: "break-word",
                    }}
                  >
                    {session.device_summary || "未知裝置"}
                  </span>
                  {session.is_current ? (
                    <span
                      style={{
                        fontSize: "0.7rem",
                        padding: "2px 6px",
                        borderRadius: "var(--ft-radius-sm)",
                        background: "var(--ft-accent-soft)",
                        color: "var(--ft-accent)",
                        fontWeight: 600,
                      }}
                    >
                      目前裝置
                    </span>
                  ) : null}
                </div>
                <div
                  style={{
                    fontSize: "0.75rem",
                    color: "var(--ft-text-muted)",
                    marginTop: "4px",
                  }}
                >
                  登入：{formatDateTime(session.created_at)} · 最後活動：
                  {formatDateTime(session.last_seen_at)}
                </div>
                <div
                  style={{
                    fontSize: "0.72rem",
                    color: "var(--ft-text-faint)",
                    marginTop: "2px",
                  }}
                >
                  到期：{formatDateTime(session.expires_at)}
                </div>
              </div>
              {session.is_current ? null : (
                <button
                  type="button"
                  data-testid={`revoke-session-${session.id}`}
                  disabled={busyId !== null}
                  onClick={() => void handleRevoke(session)}
                  style={{ ...panelBtnCancel, minHeight: 40, flexShrink: 0 }}
                >
                  {busyId === session.id ? "撤銷中…" : "撤銷"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

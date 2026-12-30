import type React from "react";
import { useCallback, useEffect, useState } from "react";
import {
  createRegistrationInvite,
  listRegistrationInvites,
  type RegistrationInviteRow,
  revokeRegistrationInvite,
} from "@/shared/auth/authApi";
import { getActiveLocale } from "@/shared/i18n";
import { errorMessage } from "@/shared/lib/errorMessage";

function statusLabel(s: string): string {
  if (s === "pending") return "待使用";
  if (s === "used") return "已使用";
  if (s === "revoked") return "已撤銷";
  if (s === "expired") return "已過期";
  return s;
}

export default function RegistrationInvitesPanel() {
  const [invites, setInvites] = useState<RegistrationInviteRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setInvites(await listRegistrationInvites());
    } catch (err) {
      setMsg(errorMessage(err, "無法載入邀請列表"));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleCreate = async () => {
    setBusy(true);
    setMsg(null);
    setCreatedToken(null);
    setInviteUrl(null);
    try {
      const res = await createRegistrationInvite();
      setCreatedToken(res.token);
      const url = `${window.location.origin}${window.location.pathname}?reg_invite=${encodeURIComponent(res.token)}`;
      setInviteUrl(url);
      setMsg("註冊邀請已建立（完整連結僅顯示一次）");
      await refresh();
    } catch (err) {
      setMsg(errorMessage(err, "建立邀請失敗"));
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (inviteId: string) => {
    if (!window.confirm("撤銷此註冊邀請？連結將立刻失效。")) return;
    setBusy(true);
    try {
      await revokeRegistrationInvite(inviteId);
      setMsg("已撤銷");
      await refresh();
    } catch (err) {
      setMsg(errorMessage(err, "撤銷失敗"));
    } finally {
      setBusy(false);
    }
  };

  const copyToken = async () => {
    const text = inviteUrl || createdToken;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setMsg("已複製註冊邀請連結");
    } catch {
      setMsg("請手動複製連結");
    }
  };

  const pending = invites.filter((i) => i.status === "pending");

  return (
    <div className="settings-section">
      <p
        style={{
          margin: "0 0 12px",
          fontSize: "0.8rem",
          color: "var(--ft-text-muted)",
          lineHeight: 1.45,
        }}
      >
        產生一次性註冊邀請給新用戶開帳號。這與「共享帳本」成員邀請不同；帳本邀請請在帳本成員面板操作。
      </p>

      <button
        type="button"
        disabled={busy}
        onClick={() => void handleCreate()}
        style={primaryBtn}
      >
        {busy ? "處理中…" : "產生註冊邀請"}
      </button>

      {msg ? (
        <p
          style={{
            margin: "12px 0 0",
            fontSize: "0.75rem",
            color: msg.includes("失敗")
              ? "var(--ft-danger-text)"
              : "var(--ft-success)",
          }}
        >
          {msg}
        </p>
      ) : null}

      {createdToken && inviteUrl ? (
        <div style={tokenBox}>
          <div style={tokenWarn}>完整連結僅顯示一次，請立即複製分享</div>
          <div style={tokenUrl}>{inviteUrl}</div>
          <button
            type="button"
            onClick={() => void copyToken()}
            style={copyBtn}
          >
            複製連結
          </button>
        </div>
      ) : null}

      <h3
        style={{
          margin: "20px 0 8px",
          fontSize: "0.85rem",
          color: "var(--ft-text-dim)",
          fontWeight: 600,
        }}
      >
        最近邀請（待使用 {pending.length}）
      </h3>
      {invites.length === 0 ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.85rem",
            color: "var(--ft-text-faint)",
          }}
        >
          尚無註冊邀請。
        </p>
      ) : (
        <ul
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          {invites.map((i) => (
            <li key={i.id} style={inviteRow}>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: "0.8rem",
                    color: "var(--ft-text-secondary)",
                  }}
                >
                  {statusLabel(i.status)}
                </div>
                <div
                  style={{ fontSize: "0.65rem", color: "var(--ft-text-faint)" }}
                >
                  到期{" "}
                  {new Date(i.expires_at).toLocaleString(getActiveLocale(), {
                    timeZone: "Asia/Taipei",
                  })}
                </div>
              </div>
              {i.status === "pending" ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRevoke(i.id)}
                  style={revokeBtn}
                >
                  撤銷
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const primaryBtn: React.CSSProperties = {
  padding: "8px 12px",
  fontSize: "0.8rem",
  fontWeight: 600,
  borderRadius: "8px",
  border: "1px solid var(--ft-accent-soft)",
  background: "var(--ft-accent-soft)",
  color: "var(--ft-accent-text)",
  cursor: "pointer",
};

const copyBtn: React.CSSProperties = {
  marginTop: 8,
  padding: "4px 8px",
  fontSize: "0.7rem",
  borderRadius: "6px",
  border: "1px solid var(--ft-glass-border)",
  background: "transparent",
  color: "var(--ft-accent-text)",
  cursor: "pointer",
};

const revokeBtn: React.CSSProperties = {
  padding: "4px 8px",
  fontSize: "0.7rem",
  borderRadius: "6px",
  border: "1px solid var(--ft-danger-soft)",
  background: "transparent",
  color: "var(--ft-danger-pale)",
  cursor: "pointer",
  whiteSpace: "nowrap",
};

const tokenBox: React.CSSProperties = {
  marginTop: 12,
  padding: 12,
  borderRadius: 8,
  border: "1px solid var(--ft-accent-soft)",
  background: "var(--ft-glass-bg)",
};

const tokenWarn: React.CSSProperties = {
  fontSize: "0.7rem",
  color: "var(--ft-warning)",
  marginBottom: 8,
};

const tokenUrl: React.CSSProperties = {
  fontSize: "0.7rem",
  color: "var(--ft-text-secondary)",
  wordBreak: "break-all",
  fontFamily: "ui-monospace, monospace",
};

const inviteRow: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 12,
  padding: "10px 12px",
  borderRadius: 8,
  border: "1px solid var(--ft-hover-wash)",
  background: "var(--ft-glass-bg)",
};

import { type FormEvent, useId } from "react";
import type { SharingInviteRow } from "@/shared/sharing";
import AppSelect from "@/shared/ui/AppSelect";
import { EmailInput } from "@/shared/ui/EmailInput";
import {
  fieldLabel,
  formStyle,
  ghostBtn,
  hintStyle,
  inputStyle,
  inviteRow,
  primaryBtn,
  roleLabel,
  sectionLabel,
  tokenBox,
  tokenUrl,
  tokenWarn,
} from "./ledgerMembersStyles";

export function LedgerInvitesSection({
  email,
  role,
  busy,
  createdToken,
  inviteUrl,
  pendingInvites,
  onEmailChange,
  onRoleChange,
  onCreate,
  onCopyToken,
  onRevoke,
}: {
  email: string;
  role: "editor" | "viewer";
  busy: boolean;
  createdToken: string | null;
  inviteUrl: string | null;
  pendingInvites: SharingInviteRow[];
  onEmailChange: (v: string) => void;
  onRoleChange: (v: "editor" | "viewer") => void;
  onCreate: (e: FormEvent) => void;
  onCopyToken: () => void;
  onRevoke: (id: string) => void;
}) {
  const emailId = useId();
  const roleLabelId = useId();
  return (
    <>
      <form onSubmit={onCreate} style={formStyle}>
        <div style={sectionLabel}>建立邀請</div>
        <p style={hintStyle}>預設 7 天、單次使用；僅擁有者可建立</p>
        <div style={fieldLabel}>
          <label htmlFor={emailId}>Email（可選）</label>
          <EmailInput
            id={emailId}
            autoComplete="off"
            value={email}
            onValueChange={onEmailChange}
            placeholder="綁定後僅該信箱可接受"
            suggestMode="always"
            style={inputStyle}
          />
        </div>
        <div style={fieldLabel}>
          <span id={roleLabelId}>加入後角色</span>
          <AppSelect
            value={role}
            onChange={(v) => onRoleChange(v as "editor" | "viewer")}
            options={[
              { value: "editor", label: "編輯" },
              { value: "viewer", label: "唯讀" },
            ]}
            aria-labelledby={roleLabelId}
            disabled={busy}
          />
        </div>
        <button type="submit" disabled={busy} style={primaryBtn}>
          建立邀請連結
        </button>
      </form>

      {createdToken && inviteUrl ? (
        <div style={tokenBox}>
          <div style={tokenWarn}>請立刻複製（之後無法再看完整連結）</div>
          <div style={tokenUrl}>{inviteUrl}</div>
          <button type="button" onClick={onCopyToken} style={ghostBtn}>
            複製連結
          </button>
        </div>
      ) : null}

      {pendingInvites.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={sectionLabel}>待接受</div>
          {pendingInvites.map((i) => (
            <div key={i.id} style={inviteRow}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ color: "var(--ft-text-secondary)" }}>
                  {i.email || "開放連結"}
                  <span
                    style={{ color: "var(--ft-text-faint)", marginLeft: 6 }}
                  >
                    · {roleLabel(i.role)}
                  </span>
                </div>
                <div style={{ color: "var(--ft-text-faint)", marginTop: 2 }}>
                  到期 {new Date(i.expires_at).toLocaleDateString()}
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => onRevoke(i.id)}
                style={ghostBtn}
              >
                撤銷
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}

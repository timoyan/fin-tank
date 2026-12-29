import { type FormEvent, useId } from "react";
import { useTranslation } from "react-i18next";
import { getActiveLocale } from "@/shared/i18n";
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
  const { t } = useTranslation("share");
  const emailId = useId();
  const roleLabelId = useId();
  return (
    <>
      <form onSubmit={onCreate} style={formStyle}>
        <div style={sectionLabel}>{t("members.sectionCreateInvite")}</div>
        <p style={hintStyle}>{t("members.inviteHint")}</p>
        <div style={fieldLabel}>
          <label htmlFor={emailId}>{t("members.emailLabel")}</label>
          <EmailInput
            id={emailId}
            autoComplete="off"
            value={email}
            onValueChange={onEmailChange}
            placeholder={t("members.emailPlaceholder")}
            suggestMode="always"
            style={inputStyle}
          />
        </div>
        <div style={fieldLabel}>
          <span id={roleLabelId}>{t("members.roleAfterJoin")}</span>
          <AppSelect
            value={role}
            onChange={(v) => onRoleChange(v as "editor" | "viewer")}
            options={[
              { value: "editor", label: t("members.roleEditor") },
              { value: "viewer", label: t("members.roleViewer") },
            ]}
            aria-labelledby={roleLabelId}
            disabled={busy}
          />
        </div>
        <button type="submit" disabled={busy} style={primaryBtn}>
          {t("members.createInviteBtn")}
        </button>
      </form>

      {createdToken && inviteUrl ? (
        <div style={tokenBox}>
          <div style={tokenWarn}>{t("members.copyNowWarn")}</div>
          <div style={tokenUrl}>{inviteUrl}</div>
          <button type="button" onClick={onCopyToken} style={ghostBtn}>
            {t("members.copyLink")}
          </button>
        </div>
      ) : null}

      {pendingInvites.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={sectionLabel}>{t("members.sectionPending")}</div>
          {pendingInvites.map((i) => (
            <div key={i.id} style={inviteRow}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ color: "var(--ft-text-secondary)" }}>
                  {i.email || t("members.openLink")}
                  <span
                    style={{ color: "var(--ft-text-faint)", marginLeft: 6 }}
                  >
                    · {roleLabel(i.role)}
                  </span>
                </div>
                <div style={{ color: "var(--ft-text-faint)", marginTop: 2 }}>
                  {t("members.expiresAt", {
                    date: new Date(i.expires_at).toLocaleDateString(
                      getActiveLocale(),
                    ),
                  })}
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => onRevoke(i.id)}
                style={ghostBtn}
              >
                {t("members.revoke")}
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}

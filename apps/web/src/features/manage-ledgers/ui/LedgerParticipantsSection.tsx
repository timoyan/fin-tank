import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { AuthUser } from "@/shared/auth/authApi";
import { memberLabel } from "@/shared/ledger/ledgerMembership";
import type {
  LedgerMember,
  LedgerParticipant,
} from "@/shared/model/finance/types";
import {
  emptyStyle,
  fieldLabel,
  formStyle,
  ghostBtn,
  hintStyle,
  inputStyle,
  listStyle,
  memberActions,
  memberMeta,
  memberName,
  memberRow,
  primaryBtn,
  rolePill,
  sectionLabel,
  youTag,
} from "./ledgerMembersStyles";

export function LedgerParticipantsSection({
  members,
  guests,
  user,
  isOwner,
  busy,
  guestName,
  onGuestNameChange,
  onAddGuest,
  onRenameGuest,
  onRemoveGuest,
}: {
  members: LedgerMember[];
  guests: LedgerParticipant[];
  user: AuthUser | null;
  isOwner: boolean;
  busy: boolean;
  guestName: string;
  onGuestNameChange: (v: string) => void;
  onAddGuest: (e: FormEvent) => void;
  onRenameGuest: (id: string, current: string) => void;
  onRemoveGuest: (id: string) => void;
}) {
  const { t } = useTranslation("share");
  return (
    <>
      <div style={sectionLabel}>{t("members.sectionParticipants")}</div>
      <p style={hintStyle}>{t("members.participantsHint")}</p>
      <ul style={listStyle}>
        {members.map((m) => (
          <li key={`m-${m.user_id}`} style={memberRow}>
            <div style={memberMeta}>
              <span style={memberName}>
                {memberLabel(m)}
                {m.user_id === user?.id ? (
                  <span style={youTag}>{t("members.youTag")}</span>
                ) : null}
              </span>
              <span style={rolePill("member")}>{t("members.memberTag")}</span>
            </div>
          </li>
        ))}
        {guests.map((g) => (
          <li key={g.id} style={memberRow}>
            <div style={memberMeta}>
              <span style={memberName}>{g.display_name}</span>
              <span style={rolePill("guest")}>{t("members.guestTag")}</span>
            </div>
            {isOwner ? (
              <div style={memberActions}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRenameGuest(g.id, g.display_name)}
                  style={ghostBtn}
                >
                  {t("members.rename")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRemoveGuest(g.id)}
                  style={ghostBtn}
                >
                  {t("members.remove")}
                </button>
              </div>
            ) : null}
          </li>
        ))}
        {members.length === 0 && guests.length === 0 ? (
          <li style={emptyStyle}>{t("members.noParticipants")}</li>
        ) : null}
      </ul>
      {isOwner ? (
        <form onSubmit={onAddGuest} style={formStyle}>
          <label style={fieldLabel}>
            {t("members.addGuestLabel")}
            <input
              type="text"
              value={guestName}
              onChange={(e) => onGuestNameChange(e.target.value)}
              placeholder={t("members.addGuestPlaceholder")}
              maxLength={80}
              style={inputStyle}
            />
          </label>
          <button
            type="submit"
            disabled={busy || !guestName.trim()}
            style={primaryBtn}
          >
            {t("members.addGuestBtn")}
          </button>
        </form>
      ) : null}
    </>
  );
}

import type { FormEvent } from "react";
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
  return (
    <>
      <div style={sectionLabel}>分攤對象</div>
      <p style={hintStyle}>
        已接受邀請的會員自動納入實付／分攤；此處可再新增未註冊對象（僅顯示名稱，不能登入改帳）。
      </p>
      <ul style={listStyle}>
        {members.map((m) => (
          <li key={`m-${m.user_id}`} style={memberRow}>
            <div style={memberMeta}>
              <span style={memberName}>
                {memberLabel(m)}
                {m.user_id === user?.id ? <span style={youTag}>你</span> : null}
              </span>
              <span style={rolePill("member")}>會員</span>
            </div>
          </li>
        ))}
        {guests.map((g) => (
          <li key={g.id} style={memberRow}>
            <div style={memberMeta}>
              <span style={memberName}>{g.display_name}</span>
              <span style={rolePill("guest")}>未註冊</span>
            </div>
            {isOwner ? (
              <div style={memberActions}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRenameGuest(g.id, g.display_name)}
                  style={ghostBtn}
                >
                  改名
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRemoveGuest(g.id)}
                  style={ghostBtn}
                >
                  移除
                </button>
              </div>
            ) : null}
          </li>
        ))}
        {members.length === 0 && guests.length === 0 ? (
          <li style={emptyStyle}>尚無分攤對象（同步後會顯示會員）</li>
        ) : null}
      </ul>
      {isOwner ? (
        <form onSubmit={onAddGuest} style={formStyle}>
          <label style={fieldLabel}>
            新增未註冊對象
            <input
              type="text"
              value={guestName}
              onChange={(e) => onGuestNameChange(e.target.value)}
              placeholder="顯示名稱"
              maxLength={80}
              style={inputStyle}
            />
          </label>
          <button
            type="submit"
            disabled={busy || !guestName.trim()}
            style={primaryBtn}
          >
            新增分攤對象
          </button>
        </form>
      ) : null}
    </>
  );
}

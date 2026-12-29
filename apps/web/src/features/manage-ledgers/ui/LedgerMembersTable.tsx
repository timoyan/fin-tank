import type { AuthUser } from "@/shared/auth/authApi";
import { memberLabel } from "@/shared/ledger/ledgerMembership";
import type { LedgerMember } from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import {
  emptyStyle,
  ghostBtn,
  listStyle,
  memberActions,
  memberMeta,
  memberName,
  memberRow,
  roleLabel,
  rolePill,
  roleSelectStyle,
  sectionLabel,
  youTag,
} from "./ledgerMembersStyles";

export function LedgerMembersTable({
  members,
  user,
  isOwner,
  busy,
  onRoleChange,
  onRemove,
}: {
  members: LedgerMember[];
  user: AuthUser | null;
  isOwner: boolean;
  busy: boolean;
  onRoleChange: (userId: string, role: "editor" | "viewer") => void;
  onRemove: (userId: string) => void;
}) {
  return (
    <>
      <div style={sectionLabel}>成員</div>
      <ul style={listStyle}>
        {members.length === 0 ? (
          <li style={emptyStyle}>
            尚無成員資料（同步後會顯示；建立者為 owner）
          </li>
        ) : (
          members.map((m) => {
            const canChangeRole = isOwner && m.role !== "owner";
            return (
              <li key={m.user_id} style={memberRow}>
                <div style={memberMeta}>
                  <span style={memberName}>
                    {memberLabel(m)}
                    {m.user_id === user?.id ? (
                      <span style={youTag}>你</span>
                    ) : null}
                  </span>
                  {!canChangeRole ? (
                    <span style={rolePill(m.role)}>{roleLabel(m.role)}</span>
                  ) : null}
                </div>
                {canChangeRole ? (
                  <div style={memberActions}>
                    <AppSelect
                      value={m.role === "viewer" ? "viewer" : "editor"}
                      onChange={(v) =>
                        onRoleChange(m.user_id, v as "editor" | "viewer")
                      }
                      options={[
                        { value: "editor", label: "編輯" },
                        { value: "viewer", label: "唯讀" },
                      ]}
                      aria-label={`角色 ${memberLabel(m)}`}
                      disabled={busy}
                      style={roleSelectStyle}
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRemove(m.user_id)}
                      style={ghostBtn}
                    >
                      移除
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })
        )}
      </ul>
    </>
  );
}

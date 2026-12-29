import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation("share");
  return (
    <>
      <div style={sectionLabel}>{t("members.sectionMembers")}</div>
      <ul style={listStyle}>
        {members.length === 0 ? (
          <li style={emptyStyle}>{t("members.noMembers")}</li>
        ) : (
          members.map((m) => {
            const canChangeRole = isOwner && m.role !== "owner";
            return (
              <li key={m.user_id} style={memberRow}>
                <div style={memberMeta}>
                  <span style={memberName}>
                    {memberLabel(m)}
                    {m.user_id === user?.id ? (
                      <span style={youTag}>{t("members.youTag")}</span>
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
                        { value: "editor", label: t("members.roleEditor") },
                        { value: "viewer", label: t("members.roleViewer") },
                      ]}
                      aria-label={t("members.roleAria", {
                        name: memberLabel(m),
                      })}
                      disabled={busy}
                      style={roleSelectStyle}
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRemove(m.user_id)}
                      style={ghostBtn}
                    >
                      {t("members.remove")}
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

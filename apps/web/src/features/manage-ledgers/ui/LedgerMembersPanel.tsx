import { useMemo, useState } from "react";
import { useShallow } from "zustand/shallow";
import { queryKeys } from "@/shared/api/queryKeys";
import type { AuthUser } from "@/shared/auth/authApi";
import {
  canManageLedger,
  ledgerMembersFor,
  ledgerParticipantsFor,
} from "@/shared/ledger/ledgerMembership";
import { errorMessage } from "@/shared/lib/errorMessage";
import {
  useMergedLedgerMembers,
  useMergedLedgerParticipants,
  useMergedSharedLedgers,
  useSharedReadsEnabled,
} from "@/shared/lib/useSharedReadQuery";
import { useFinanceStore } from "@/shared/model/finance/store";
import { useShareMembersController } from "@/shared/sharing";
import { ShareMembersInvitesSkeleton } from "@/shared/ui/ShareMembersInvitesSkeleton";
import { ensureLedgerSynced } from "../api/ensureLedgerSynced";
import {
  createLedgerInvite,
  fetchLedgerMembers,
  listLedgerInvites,
  removeLedgerMember,
  revokeLedgerInvite,
  updateLedgerMemberRole,
} from "../api/ledgerInviteApi";
import { updateLedgerMcpAccess } from "../api/ledgerMcpAccessApi";
import {
  createLedgerParticipant,
  fetchLedgerParticipants,
  removeLedgerParticipant,
  renameLedgerParticipant,
} from "../api/ledgerParticipantApi";
import { LedgerInvitesSection } from "./LedgerInvitesSection";
import { LedgerMembersTable } from "./LedgerMembersTable";
import { LedgerParticipantsSection } from "./LedgerParticipantsSection";
import {
  divider,
  hintStyle,
  msgStyle,
  pauseBtnStyle,
  pauseRowStyle,
} from "./ledgerMembersStyles";

type Props = {
  ledgerId: string;
  user: AuthUser | null;
  /** 嵌入 tab／對話框時略過手風琴，內容一律展開 */
  embedded?: boolean;
};

const CONTROLLER_LABELS = {
  refreshFailed: "無法載入成員（請先同步）",
  inviteCreated: "邀請已建立（完整連結僅顯示一次）",
  createInviteFailed: "建立邀請失敗",
  revoked: "已撤銷",
  revokeFailed: "撤銷失敗",
  roleChangeFailed: "變更角色失敗",
  removeFailed: "移除失敗",
  guestAdded: "已新增分攤對象",
  addGuestFailed: "新增分攤對象失敗",
  renameGuestFailed: "重新命名失敗",
  removeGuestFailed: "移除失敗",
  copied: "已複製邀請連結",
  copyManual: "請手動複製連結",
  confirmRevoke: "撤銷此邀請？連結將立刻失效。",
  confirmRemoveMember: "移除此成員？",
  confirmRemoveGuest: "移除此分攤對象？歷史流水仍保留其名稱。",
  renamePrompt: "顯示名稱",
} as const;

export default function LedgerMembersPanel({
  ledgerId,
  user,
  embedded = false,
}: Props) {
  const { ledgerMembers, ledgerParticipants, ledgers } = useFinanceStore(
    useShallow((s) => ({
      ledgerMembers: s.ledgerMembers || [],
      ledgerParticipants: s.ledgerParticipants || [],
      ledgers: s.ledgers || [],
    })),
  );
  const sharedReadsEnabled = useSharedReadsEnabled(user != null);
  const { value: sharedLedgers } = useMergedSharedLedgers(
    ledgers,
    sharedReadsEnabled,
  );
  const replaceLedgerMembers = useFinanceStore((s) => s.replaceLedgerMembers);
  const replaceLedgerParticipants = useFinanceStore(
    (s) => s.replaceLedgerParticipants,
  );
  const saveLedger = useFinanceStore((s) => s.saveLedger);

  const { value: mergedMembers } = useMergedLedgerMembers(
    ledgerMembers,
    ledgerId,
    sharedReadsEnabled,
  );
  const { value: mergedParticipants } = useMergedLedgerParticipants(
    ledgerParticipants,
    ledgerId,
    sharedReadsEnabled,
  );

  const ledger = sharedLedgers.find(
    (t) => t.id === ledgerId && t.is_deleted !== 1,
  );
  const members = useMemo(
    () => ledgerMembersFor(mergedMembers, ledgerId),
    [mergedMembers, ledgerId],
  );
  const guests = useMemo(
    () => ledgerParticipantsFor(mergedParticipants, ledgerId),
    [mergedParticipants, ledgerId],
  );
  const isOwner = canManageLedger(
    mergedMembers,
    ledgerId,
    user?.id,
    ledger?.owner_user_id,
  );

  const {
    invites,
    email,
    setEmail,
    role,
    setRole,
    guestName,
    setGuestName,
    busy,
    msg,
    setMsg,
    createdToken,
    inviteUrl,
    open,
    setOpen,
    handleCreateInvite,
    handleRevoke,
    handleRoleChange,
    handleRemove,
    handleAddGuest,
    handleRenameGuest,
    handleRemoveGuest,
    copyToken,
  } = useShareMembersController({
    containerId: ledgerId,
    isOwner,
    embedded,
    userId: user?.id,
    mergedMembers,
    labels: CONTROLLER_LABELS,
    ensureSynced: ensureLedgerSynced,
    fetchMembers: fetchLedgerMembers,
    fetchParticipants: fetchLedgerParticipants,
    listInvites: listLedgerInvites,
    createInvite: createLedgerInvite,
    revokeInvite: revokeLedgerInvite,
    updateMemberRole: updateLedgerMemberRole,
    removeMember: removeLedgerMember,
    createParticipant: createLedgerParticipant,
    renameParticipant: renameLedgerParticipant,
    removeParticipant: removeLedgerParticipant,
    replaceMembers: replaceLedgerMembers,
    replaceParticipants: replaceLedgerParticipants,
    membersQueryKey: queryKeys.shared.ledgers.members(ledgerId),
    participantsQueryKey: queryKeys.shared.ledgers.participants(ledgerId),
    buildInviteUrl: (token) =>
      `${window.location.origin}${window.location.pathname}?invite=${encodeURIComponent(token)}`,
  });

  const handleToggleSharingPaused = () => {
    if (!isOwner || !ledger) return;
    const nextPaused: 0 | 1 = ledger.sharing_paused === 1 ? 0 : 1;
    if (
      !window.confirm(
        nextPaused === 1
          ? "暫停共編後，成員仍可查看，但僅你可新增／修改／刪除支出。確定？"
          : "恢復共編後，編輯成員可再次修改支出。確定？",
      )
    ) {
      return;
    }
    saveLedger({
      ...ledger,
      sharing_paused: nextPaused,
      sharing_paused_at: Date.now(),
    });
    setMsg(nextPaused === 1 ? "已暫停共編" : "已恢復共編");
  };

  const mcpAllowed = ledger?.allow_mcp_access !== 0;
  const [mcpBusy, setMcpBusy] = useState(false);

  const handleToggleMcpAccess = async () => {
    if (!isOwner || !ledger || mcpBusy) return;
    const nextAllow = !mcpAllowed;
    setMcpBusy(true);
    try {
      const res = await updateLedgerMcpAccess(ledger.id, nextAllow);
      saveLedger({
        ...ledger,
        allow_mcp_access: res.allow_mcp_access,
      });
      setMsg(
        res.allow_mcp_access === 1
          ? "已開放外部 AI 代理存取（MCP）"
          : "已停用外部 AI 代理存取（MCP）",
      );
    } catch (err) {
      setMsg(errorMessage(err, "更新外部 AI 代理設定失敗"));
    } finally {
      setMcpBusy(false);
    }
  };

  const pendingInvites = invites.filter((i) => i.status === "pending");
  const memberCount = members.length;
  const guestCount = guests.length;
  const summaryParts = [
    memberCount > 0 ? `${memberCount} 人` : null,
    guestCount > 0 ? `${guestCount} 分攤` : null,
    memberCount >= 2 ? "共享" : null,
    ledger?.sharing_paused === 1 ? "已暫停" : null,
    pendingInvites.length > 0 ? `${pendingInvites.length} 待接受` : null,
  ].filter(Boolean);

  return (
    <ShareMembersInvitesSkeleton
      containerNoun="帳本"
      embedded={embedded}
      open={open}
      onToggle={() => setOpen((v) => !v)}
      summary={summaryParts.join(" · ") || null}
    >
      {members.length >= 2 ? <p style={hintStyle}>離線衝突以較新為準</p> : null}

      {isOwner ? (
        <>
          <div style={pauseRowStyle}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: "0.8rem",
                  color: "var(--ft-text-secondary)",
                }}
              >
                {ledger?.sharing_paused === 1 ? "共編已暫停" : "共編進行中"}
              </div>
              <div style={hintStyle}>
                暫停後成員仍可讀；僅擁有者可改支出。邀請建立／接受不受影響。
              </div>
            </div>
            <button
              type="button"
              disabled={busy || !ledger}
              onClick={handleToggleSharingPaused}
              style={pauseBtnStyle(ledger?.sharing_paused === 1)}
            >
              {ledger?.sharing_paused === 1 ? "恢復共編" : "暫停共編"}
            </button>
          </div>
          <div style={pauseRowStyle} data-testid="ledger-mcp-access-row">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: "0.8rem",
                  color: "var(--ft-text-secondary)",
                }}
              >
                {mcpAllowed
                  ? "外部 AI 代理存取（MCP）：已開放"
                  : "外部 AI 代理存取（MCP）：已停用"}
              </div>
              <div style={hintStyle}>
                停用後將封鎖所有成員透過外部 AI
                代理讀寫此帳本；網頁／手機與「聊聊」不受影響。
              </div>
            </div>
            <button
              type="button"
              data-testid="ledger-mcp-access-toggle"
              disabled={busy || mcpBusy || !ledger}
              onClick={() => void handleToggleMcpAccess()}
              style={pauseBtnStyle(!mcpAllowed)}
            >
              {mcpBusy ? "更新中…" : mcpAllowed ? "停用 MCP" : "開放 MCP"}
            </button>
          </div>
        </>
      ) : null}

      <LedgerMembersTable
        members={members}
        user={user}
        isOwner={isOwner}
        busy={busy}
        onRoleChange={(userId, nextRole) =>
          void handleRoleChange(userId, nextRole)
        }
        onRemove={(userId) => void handleRemove(userId)}
      />

      <div style={divider} />
      <LedgerParticipantsSection
        members={members}
        guests={guests}
        user={user}
        isOwner={isOwner}
        busy={busy}
        guestName={guestName}
        onGuestNameChange={setGuestName}
        onAddGuest={handleAddGuest}
        onRenameGuest={(id, current) => void handleRenameGuest(id, current)}
        onRemoveGuest={(id) => void handleRemoveGuest(id)}
      />

      {isOwner ? (
        <>
          <div style={divider} />
          <LedgerInvitesSection
            email={email}
            role={role}
            busy={busy}
            createdToken={createdToken}
            inviteUrl={inviteUrl}
            pendingInvites={pendingInvites}
            onEmailChange={setEmail}
            onRoleChange={setRole}
            onCreate={handleCreateInvite}
            onCopyToken={() => void copyToken()}
            onRevoke={(id) => void handleRevoke(id)}
          />
        </>
      ) : null}

      {msg ? <div style={msgStyle}>{msg}</div> : null}
    </ShareMembersInvitesSkeleton>
  );
}

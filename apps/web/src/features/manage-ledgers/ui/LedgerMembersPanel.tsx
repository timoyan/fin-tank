import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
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

export default function LedgerMembersPanel({
  ledgerId,
  user,
  embedded = false,
}: Props) {
  const { t } = useTranslation("share");
  const controllerLabels = useMemo(
    () => ({
      refreshFailed: t("members.controller.refreshFailed"),
      inviteCreated: t("members.controller.inviteCreated"),
      createInviteFailed: t("members.controller.createInviteFailed"),
      revoked: t("members.controller.revoked"),
      revokeFailed: t("members.controller.revokeFailed"),
      roleChangeFailed: t("members.controller.roleChangeFailed"),
      removeFailed: t("members.controller.removeFailed"),
      guestAdded: t("members.controller.guestAdded"),
      addGuestFailed: t("members.controller.addGuestFailed"),
      renameGuestFailed: t("members.controller.renameGuestFailed"),
      removeGuestFailed: t("members.controller.removeGuestFailed"),
      copied: t("members.controller.copied"),
      copyManual: t("members.controller.copyManual"),
      confirmRevoke: t("members.controller.confirmRevoke"),
      confirmRemoveMember: t("members.controller.confirmRemoveMember"),
      confirmRemoveGuest: t("members.controller.confirmRemoveGuest"),
      renamePrompt: t("members.controller.renamePrompt"),
    }),
    [t],
  );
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
    labels: controllerLabels,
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
          ? t("members.confirmPause")
          : t("members.confirmResume"),
      )
    ) {
      return;
    }
    saveLedger({
      ...ledger,
      sharing_paused: nextPaused,
      sharing_paused_at: Date.now(),
    });
    setMsg(nextPaused === 1 ? t("members.msgPaused") : t("members.msgResumed"));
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
          ? t("members.mcpMsgEnabled")
          : t("members.mcpMsgDisabled"),
      );
    } catch (err) {
      setMsg(errorMessage(err, t("members.mcpUpdateFailed")));
    } finally {
      setMcpBusy(false);
    }
  };

  const pendingInvites = invites.filter((i) => i.status === "pending");
  const memberCount = members.length;
  const guestCount = guests.length;
  const summaryParts = [
    memberCount > 0
      ? t("members.summaryMembers", { count: memberCount })
      : null,
    guestCount > 0 ? t("members.summaryGuests", { count: guestCount }) : null,
    memberCount >= 2 ? t("members.summaryShared") : null,
    ledger?.sharing_paused === 1 ? t("members.summaryPaused") : null,
    pendingInvites.length > 0
      ? t("members.summaryPending", { count: pendingInvites.length })
      : null,
  ].filter(Boolean);

  return (
    <ShareMembersInvitesSkeleton
      containerNoun={t("members.containerNoun")}
      embedded={embedded}
      open={open}
      onToggle={() => setOpen((v) => !v)}
      summary={summaryParts.join(" · ") || null}
    >
      {members.length >= 2 ? (
        <p style={hintStyle}>{t("members.offlineHint")}</p>
      ) : null}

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
                {ledger?.sharing_paused === 1
                  ? t("members.pausedTitle")
                  : t("members.activeTitle")}
              </div>
              <div style={hintStyle}>{t("members.pauseHint")}</div>
            </div>
            <button
              type="button"
              disabled={busy || !ledger}
              onClick={handleToggleSharingPaused}
              style={pauseBtnStyle(ledger?.sharing_paused === 1)}
            >
              {ledger?.sharing_paused === 1
                ? t("members.resumeBtn")
                : t("members.pauseBtn")}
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
                  ? t("members.mcpAllowed")
                  : t("members.mcpDisabled")}
              </div>
              <div style={hintStyle}>{t("members.mcpHint")}</div>
            </div>
            <button
              type="button"
              data-testid="ledger-mcp-access-toggle"
              disabled={busy || mcpBusy || !ledger}
              onClick={() => void handleToggleMcpAccess()}
              style={pauseBtnStyle(!mcpAllowed)}
            >
              {mcpBusy
                ? t("members.mcpBusy")
                : mcpAllowed
                  ? t("members.mcpDisableBtn")
                  : t("members.mcpEnableBtn")}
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

import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import { queryKeys } from "@/shared/api/queryKeys";
import type { AuthUser } from "@/shared/auth/authApi";
import { errorMessage } from "@/shared/lib/errorMessage";
import {
  useMergedPortfolioMembers,
  useMergedPortfolioParticipants,
  useMergedSharedPortfolioBooks,
  useSharedReadsEnabled,
} from "@/shared/lib/useSharedReadQuery";
import { useFinanceStore } from "@/shared/model/finance/store";
import {
  canManagePortfolioBook,
  portfolioMemberLabel,
  portfolioMembersFor,
} from "@/shared/portfolio/portfolioMembership";
import { useShareMembersController } from "@/shared/sharing";
import AppSelect from "@/shared/ui/AppSelect";
import { EmailInput } from "@/shared/ui/EmailInput";
import { ShareMembersInvitesSkeleton } from "@/shared/ui/ShareMembersInvitesSkeleton";
import { ensurePortfolioBookSynced } from "../api/ensurePortfolioBookSynced";
import {
  createPortfolioInvite,
  fetchPortfolioMembers,
  listPortfolioInvites,
  removePortfolioMember,
  revokePortfolioInvite,
  updatePortfolioMemberRole,
} from "../api/portfolioInviteApi";
import { updatePortfolioMcpAccess } from "../api/portfolioMcpAccessApi";
import {
  createPortfolioParticipant,
  fetchPortfolioParticipants,
  removePortfolioParticipant,
  renamePortfolioParticipant,
} from "../api/portfolioParticipantApi";
import {
  divider,
  emptyStyle,
  formRow,
  ghostBtn,
  hintStyle,
  inputStyle,
  inviteRow,
  listStyle,
  memberActions,
  memberMeta,
  memberName,
  memberRow,
  msgStyle,
  pauseBtnStyle,
  pauseRowStyle,
  primaryBtn,
  roleLabel,
  rolePill,
  roleSelectStyle,
  sectionLabel,
  tokenBox,
  tokenUrl,
  tokenWarn,
  youTag,
} from "./portfolioMembersStyles";

type Props = {
  bookId: string;
  user: AuthUser | null;
  embedded?: boolean;
};

export default function PortfolioMembersPanel({
  bookId,
  user,
  embedded = false,
}: Props) {
  const { t } = useTranslation("portfolioBooks");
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
  const { portfolioMembers, portfolioParticipants, portfolioBooks } =
    useFinanceStore(
      useShallow((s) => ({
        portfolioMembers: s.portfolioMembers || [],
        portfolioParticipants: s.portfolioParticipants || [],
        portfolioBooks: s.portfolioBooks || [],
      })),
    );
  const sharedReadsEnabled = useSharedReadsEnabled(user != null);
  const { value: sharedBooks } = useMergedSharedPortfolioBooks(
    portfolioBooks,
    sharedReadsEnabled,
  );
  const replacePortfolioMembers = useFinanceStore(
    (s) => s.replacePortfolioMembers,
  );
  const replacePortfolioParticipants = useFinanceStore(
    (s) => s.replacePortfolioParticipants,
  );
  const savePortfolioBook = useFinanceStore((s) => s.savePortfolioBook);

  const { value: mergedMembers } = useMergedPortfolioMembers(
    portfolioMembers,
    bookId,
    sharedReadsEnabled,
  );
  const { value: mergedParticipants } = useMergedPortfolioParticipants(
    portfolioParticipants,
    bookId,
    sharedReadsEnabled,
  );

  const book = sharedBooks.find((b) => b.id === bookId && b.is_deleted !== 1);
  const members = useMemo(
    () => portfolioMembersFor(mergedMembers, bookId),
    [mergedMembers, bookId],
  );
  const guests = useMemo(
    () =>
      mergedParticipants.filter(
        (p) => p.book_id === bookId && p.is_deleted !== 1,
      ),
    [mergedParticipants, bookId],
  );
  const isOwner = canManagePortfolioBook(
    mergedMembers,
    bookId,
    user?.id,
    book?.owner_user_id,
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
    containerId: bookId,
    isOwner,
    embedded,
    userId: user?.id,
    mergedMembers,
    labels: controllerLabels,
    ensureSynced: ensurePortfolioBookSynced,
    fetchMembers: fetchPortfolioMembers,
    fetchParticipants: fetchPortfolioParticipants,
    listInvites: listPortfolioInvites,
    createInvite: createPortfolioInvite,
    revokeInvite: revokePortfolioInvite,
    updateMemberRole: updatePortfolioMemberRole,
    removeMember: removePortfolioMember,
    createParticipant: createPortfolioParticipant,
    renameParticipant: renamePortfolioParticipant,
    removeParticipant: removePortfolioParticipant,
    replaceMembers: replacePortfolioMembers,
    replaceParticipants: replacePortfolioParticipants,
    membersQueryKey: queryKeys.shared.portfolio.members(bookId),
    participantsQueryKey: queryKeys.shared.portfolio.participants(bookId),
    buildInviteUrl: (token) =>
      `${window.location.origin}/share?shareTab=portfolio&bookInvite=${encodeURIComponent(token)}`,
  });

  const handleToggleSharingPaused = () => {
    if (!book || !isOwner) return;
    const nextPaused = book.sharing_paused === 1 ? 0 : 1;
    if (
      !window.confirm(
        nextPaused === 1
          ? t("members.confirmPause")
          : t("members.confirmResume"),
      )
    ) {
      return;
    }
    savePortfolioBook({
      ...book,
      sharing_paused: nextPaused,
      sharing_paused_at: Date.now(),
    });
    setMsg(nextPaused === 1 ? t("members.msgPaused") : t("members.msgResumed"));
  };

  const mcpAllowed = book?.allow_mcp_access !== 0;
  const [mcpBusy, setMcpBusy] = useState(false);

  const handleToggleMcpAccess = async () => {
    if (!book || !isOwner || mcpBusy) return;
    const nextAllow = !mcpAllowed;
    setMcpBusy(true);
    try {
      const res = await updatePortfolioMcpAccess(book.id, nextAllow);
      savePortfolioBook({
        ...book,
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

  const summaryParts = [
    members.length > 0
      ? t("members.summaryMembers", { count: members.length })
      : null,
    guests.length > 0
      ? t("members.summaryGuests", { count: guests.length })
      : null,
    members.length >= 2 ? t("members.summaryShared") : null,
    book?.sharing_paused === 1 ? t("members.summaryPaused") : null,
  ].filter(Boolean);

  return (
    <ShareMembersInvitesSkeleton
      containerNoun={t("members.containerNoun")}
      embedded={embedded}
      open={open}
      onToggle={() => setOpen((v) => !v)}
      summary={summaryParts.join(" · ") || null}
    >
      {msg ? <p style={msgStyle}>{msg}</p> : null}

      {isOwner ? (
        <>
          <div style={pauseRowStyle} data-testid="ownerControls">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: "0.8rem",
                  color: "var(--ft-text-secondary)",
                }}
              >
                {book?.sharing_paused === 1
                  ? t("members.pausedTitle")
                  : t("members.activeTitle")}
              </div>
              <div style={hintStyle}>{t("members.pauseHint")}</div>
            </div>
            <button
              type="button"
              disabled={busy || !book}
              onClick={handleToggleSharingPaused}
              style={pauseBtnStyle(book?.sharing_paused === 1)}
            >
              {book?.sharing_paused === 1
                ? t("members.resumeBtn")
                : t("members.pauseBtn")}
            </button>
          </div>
          <div style={pauseRowStyle} data-testid="portfolio-mcp-access-row">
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
              data-testid="portfolio-mcp-access-toggle"
              disabled={busy || mcpBusy || !book}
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
                    {portfolioMemberLabel(m)}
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
                        void handleRoleChange(
                          m.user_id,
                          v === "viewer" ? "viewer" : "editor",
                        )
                      }
                      options={[
                        { value: "editor", label: t("members.roleEditor") },
                        { value: "viewer", label: t("members.roleViewer") },
                      ]}
                      aria-label={t("members.roleAria", {
                        name: portfolioMemberLabel(m),
                      })}
                      disabled={busy}
                      style={roleSelectStyle}
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRemove(m.user_id)}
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

      <div style={divider} />
      <div style={sectionLabel}>{t("members.sectionGuests")}</div>
      <p style={hintStyle}>{t("members.guestsHint")}</p>
      <ul style={listStyle}>
        {guests.length === 0 ? (
          <li style={emptyStyle}>{t("members.noGuests")}</li>
        ) : (
          guests.map((g) => (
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
                    onClick={() => void handleRenameGuest(g.id, g.display_name)}
                    style={ghostBtn}
                  >
                    {t("members.rename")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRemoveGuest(g.id)}
                    style={ghostBtn}
                  >
                    {t("members.remove")}
                  </button>
                </div>
              ) : null}
            </li>
          ))
        )}
      </ul>
      {isOwner ? (
        <form onSubmit={handleAddGuest} style={formRow}>
          <input
            placeholder={t("members.guestNamePlaceholder")}
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            style={{ ...inputStyle, flex: "1 1 140px" }}
          />
          <button type="submit" disabled={busy} style={primaryBtn}>
            {t("members.addGuestBtn")}
          </button>
        </form>
      ) : null}

      {isOwner ? (
        <>
          <div style={divider} />
          <div style={sectionLabel}>{t("members.sectionCreateInvite")}</div>
          <p style={hintStyle}>{t("members.inviteHint")}</p>
          <form onSubmit={handleCreateInvite} style={formRow}>
            <EmailInput
              aria-label={t("members.emailAria")}
              placeholder={t("members.emailPlaceholder")}
              autoComplete="off"
              value={email}
              onValueChange={setEmail}
              suggestMode="always"
              wrapperStyle={{ flex: "1 1 180px", minWidth: 0 }}
              style={inputStyle}
            />
            <AppSelect
              value={role}
              onChange={(v) => setRole(v === "viewer" ? "viewer" : "editor")}
              options={[
                { value: "editor", label: t("members.roleEditor") },
                { value: "viewer", label: t("members.roleViewer") },
              ]}
              disabled={busy}
              style={roleSelectStyle}
            />
            <button type="submit" disabled={busy} style={primaryBtn}>
              {t("members.createInviteBtn")}
            </button>
          </form>

          {inviteUrl ? (
            <div style={tokenBox}>
              <div style={tokenWarn}>{t("members.inviteLinkOnce")}</div>
              <code style={tokenUrl}>{inviteUrl}</code>
              {createdToken ? (
                <button
                  type="button"
                  style={ghostBtn}
                  onClick={() => void copyToken()}
                >
                  {t("members.copyLink")}
                </button>
              ) : null}
            </div>
          ) : null}

          {invites.length > 0 ? (
            <>
              <div style={sectionLabel}>
                {t("members.sectionPendingInvites")}
              </div>
              <ul style={listStyle}>
                {invites.map((inv) => (
                  <li key={inv.id} style={inviteRow}>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      {inv.email || t("members.openLink")} ·{" "}
                      {roleLabel(inv.role)} · {inv.status}
                    </span>
                    {inv.status === "pending" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRevoke(inv.id)}
                        style={ghostBtn}
                      >
                        {t("members.revoke")}
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      ) : (
        <p style={hintStyle}>{t("members.ownerOnlyInviteHint")}</p>
      )}
    </ShareMembersInvitesSkeleton>
  );
}

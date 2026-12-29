import { useMemo, useState } from "react";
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

const CONTROLLER_LABELS = {
  refreshFailed: "無法載入成員（請先同步）",
  inviteCreated: "邀請已建立（完整連結僅顯示一次）",
  createInviteFailed: "建立邀請失敗",
  revoked: "已撤銷",
  revokeFailed: "撤銷失敗",
  roleChangeFailed: "變更角色失敗",
  removeFailed: "移除失敗",
  guestAdded: "已新增訪客（無需帳號）",
  addGuestFailed: "新增訪客失敗",
  renameGuestFailed: "重新命名失敗",
  removeGuestFailed: "移除失敗",
  copied: "已複製邀請連結",
  copyManual: "請手動複製連結",
  confirmRevoke: "撤銷此邀請？連結將立刻失效。",
  confirmRemoveMember: "移除此成員？",
  confirmRemoveGuest: "移除此訪客？",
  renamePrompt: "顯示名稱",
} as const;

export default function PortfolioMembersPanel({
  bookId,
  user,
  embedded = false,
}: Props) {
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
    labels: CONTROLLER_LABELS,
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
          ? "暫停共編後，成員仍可查看，但僅你可新增／修改。確定？"
          : "恢復共編後，編輯成員可再次修改。確定？",
      )
    ) {
      return;
    }
    savePortfolioBook({
      ...book,
      sharing_paused: nextPaused,
      sharing_paused_at: Date.now(),
    });
    setMsg(nextPaused === 1 ? "已暫停共編" : "已恢復共編");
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
          ? "已開放外部 AI 代理存取（MCP）"
          : "已停用外部 AI 代理存取（MCP）",
      );
    } catch (err) {
      setMsg(errorMessage(err, "更新外部 AI 代理設定失敗"));
    } finally {
      setMcpBusy(false);
    }
  };

  const summaryParts = [
    members.length > 0 ? `${members.length} 人` : null,
    guests.length > 0 ? `${guests.length} 訪客` : null,
    members.length >= 2 ? "共享" : null,
    book?.sharing_paused === 1 ? "已暫停" : null,
  ].filter(Boolean);

  return (
    <ShareMembersInvitesSkeleton
      containerNoun="投資簿"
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
                {book?.sharing_paused === 1 ? "共編已暫停" : "共編進行中"}
              </div>
              <div style={hintStyle}>
                暫停後成員仍可讀；僅擁有者可改簿內資料。邀請建立／接受不受影響。
              </div>
            </div>
            <button
              type="button"
              disabled={busy || !book}
              onClick={handleToggleSharingPaused}
              style={pauseBtnStyle(book?.sharing_paused === 1)}
            >
              {book?.sharing_paused === 1 ? "恢復共編" : "暫停共編"}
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
                  ? "外部 AI 代理存取（MCP）：已開放"
                  : "外部 AI 代理存取（MCP）：已停用"}
              </div>
              <div style={hintStyle}>
                停用後將封鎖所有成員透過外部 AI
                代理存取此投資簿；網頁／手機不受影響。
              </div>
            </div>
            <button
              type="button"
              data-testid="portfolio-mcp-access-toggle"
              disabled={busy || mcpBusy || !book}
              onClick={() => void handleToggleMcpAccess()}
              style={pauseBtnStyle(!mcpAllowed)}
            >
              {mcpBusy ? "更新中…" : mcpAllowed ? "停用 MCP" : "開放 MCP"}
            </button>
          </div>
        </>
      ) : null}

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
                    {portfolioMemberLabel(m)}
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
                        void handleRoleChange(
                          m.user_id,
                          v === "viewer" ? "viewer" : "editor",
                        )
                      }
                      options={[
                        { value: "editor", label: "編輯" },
                        { value: "viewer", label: "唯讀" },
                      ]}
                      aria-label={`角色 ${portfolioMemberLabel(m)}`}
                      disabled={busy}
                      style={roleSelectStyle}
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRemove(m.user_id)}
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

      <div style={divider} />
      <div style={sectionLabel}>訪客（無需帳號）</div>
      <p style={hintStyle}>
        僅顯示名稱，無登入與編輯權。適合列上未註冊的共同關注對象；要共編請改用邀請成員。
      </p>
      <ul style={listStyle}>
        {guests.length === 0 ? (
          <li style={emptyStyle}>尚無訪客</li>
        ) : (
          guests.map((g) => (
            <li key={g.id} style={memberRow}>
              <div style={memberMeta}>
                <span style={memberName}>{g.display_name}</span>
                <span style={rolePill("guest")}>訪客</span>
              </div>
              {isOwner ? (
                <div style={memberActions}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRenameGuest(g.id, g.display_name)}
                    style={ghostBtn}
                  >
                    改名
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRemoveGuest(g.id)}
                    style={ghostBtn}
                  >
                    移除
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
            placeholder="訪客顯示名稱"
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            style={{ ...inputStyle, flex: "1 1 140px" }}
          />
          <button type="submit" disabled={busy} style={primaryBtn}>
            新增訪客
          </button>
        </form>
      ) : null}

      {isOwner ? (
        <>
          <div style={divider} />
          <div style={sectionLabel}>建立邀請</div>
          <p style={hintStyle}>預設 7 天、單次使用；僅擁有者可建立</p>
          <form onSubmit={handleCreateInvite} style={formRow}>
            <EmailInput
              aria-label="邀請對象 Email（可留空）"
              placeholder="Email（可留空）"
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
                { value: "editor", label: "編輯" },
                { value: "viewer", label: "唯讀" },
              ]}
              disabled={busy}
              style={roleSelectStyle}
            />
            <button type="submit" disabled={busy} style={primaryBtn}>
              建立邀請
            </button>
          </form>

          {inviteUrl ? (
            <div style={tokenBox}>
              <div style={tokenWarn}>邀請連結（僅顯示一次）</div>
              <code style={tokenUrl}>{inviteUrl}</code>
              {createdToken ? (
                <button
                  type="button"
                  style={ghostBtn}
                  onClick={() => void copyToken()}
                >
                  複製連結
                </button>
              ) : null}
            </div>
          ) : null}

          {invites.length > 0 ? (
            <>
              <div style={sectionLabel}>待接受／紀錄</div>
              <ul style={listStyle}>
                {invites.map((inv) => (
                  <li key={inv.id} style={inviteRow}>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      {inv.email || "開放連結"} · {roleLabel(inv.role)} ·{" "}
                      {inv.status}
                    </span>
                    {inv.status === "pending" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRevoke(inv.id)}
                        style={ghostBtn}
                      >
                        撤銷
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      ) : (
        <p style={hintStyle}>僅擁有者可邀請或調整成員。</p>
      )}
    </ShareMembersInvitesSkeleton>
  );
}

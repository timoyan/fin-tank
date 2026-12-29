import type {
  LedgerMember,
  LedgerMemberRole,
  LedgerParticipant,
} from "@/shared/model/finance/types";
import { canManageInvites, canWriteSharedContainer } from "@/shared/sharing";

export function ledgerMembersFor(
  members: LedgerMember[] | undefined,
  ledgerId: string,
): LedgerMember[] {
  return (members || []).filter((m) => m.ledger_id === ledgerId);
}

export function ledgerParticipantsFor(
  participants: LedgerParticipant[] | undefined,
  ledgerId: string,
  opts?: { includeDeleted?: boolean },
): LedgerParticipant[] {
  return (participants || []).filter(
    (p) =>
      p.ledger_id === ledgerId &&
      (opts?.includeDeleted ? true : p.is_deleted !== 1),
  );
}

/** ≥2 accepted members（含 owner）→ 多人協作帳本（共享徽章等） */
export function isMultiMemberLedger(
  members: LedgerMember[] | undefined,
  ledgerId: string,
): boolean {
  return ledgerMembersFor(members, ledgerId).length >= 2;
}

/** 分攤／實付下拉用的身分（會員 ∪ 未註冊參與者；不複製會員成 guest） */
export type LedgerParty = {
  id: string;
  label: string;
  kind: "member" | "participant";
};

export function ledgerPartiesFor(
  members: LedgerMember[] | undefined,
  participants: LedgerParticipant[] | undefined,
  ledgerId: string,
): LedgerParty[] {
  const parties: LedgerParty[] = ledgerMembersFor(members, ledgerId).map(
    (m) => ({
      id: m.user_id,
      label: memberLabel(m),
      kind: "member" as const,
    }),
  );
  for (const p of ledgerParticipantsFor(participants, ledgerId)) {
    parties.push({
      id: p.id,
      label: (p.display_name || "").trim() || p.id.slice(0, 10),
      kind: "participant",
    });
  }
  return parties;
}

/** ≥2 分攤對象（註冊成員 + 未註冊參與者）→ 開啟多人分攤 UI */
export function isMultiPartyLedger(
  members: LedgerMember[] | undefined,
  participants: LedgerParticipant[] | undefined,
  ledgerId: string,
): boolean {
  return ledgerPartiesFor(members, participants, ledgerId).length >= 2;
}

/** 驗證／白名單：members ∪ 活躍 participants */
export function splitPartyIdSet(
  members: LedgerMember[] | undefined,
  participants: LedgerParticipant[] | undefined,
  ledgerId: string,
): Set<string> {
  return new Set(
    ledgerPartiesFor(members, participants, ledgerId).map((p) => p.id),
  );
}

export function partyLabel(
  parties: LedgerParty[],
  id: string | null | undefined,
): string | null {
  if (!id) return null;
  return parties.find((p) => p.id === id)?.label ?? null;
}

export function myLedgerRole(
  members: LedgerMember[] | undefined,
  ledgerId: string,
  userId: string | null | undefined,
  ownerUserId?: string | null,
): LedgerMemberRole | null {
  if (!userId) return null;
  const mine = ledgerMembersFor(members, ledgerId).find(
    (m) => m.user_id === userId,
  );
  if (mine) return mine.role;
  if (ownerUserId && ownerUserId === userId) return "owner";
  // 舊個人帳本尚無 members：視為 owner
  if (ledgerMembersFor(members, ledgerId).length === 0) return "owner";
  return null;
}

export function canEditLedger(
  members: LedgerMember[] | undefined,
  ledgerId: string,
  userId: string | null | undefined,
  ownerUserId?: string | null,
  sharingPaused?: 0 | 1,
  /** 關閉（含舊 settled）時任何人皆不可編輯資料 */
  status?: string | null,
): boolean {
  const role = myLedgerRole(members, ledgerId, userId, ownerUserId);
  if (!role) return false;
  return canWriteSharedContainer(role, {
    status,
    sharing_paused: sharingPaused,
  });
}

export function canManageLedger(
  members: LedgerMember[] | undefined,
  ledgerId: string,
  userId: string | null | undefined,
  ownerUserId?: string | null,
): boolean {
  const role = myLedgerRole(members, ledgerId, userId, ownerUserId);
  return role !== null && canManageInvites(role);
}

export function memberLabel(m: LedgerMember): string {
  const nick = (m.nickname || "").trim();
  if (nick) return nick;
  return m.user_id.slice(0, 10);
}

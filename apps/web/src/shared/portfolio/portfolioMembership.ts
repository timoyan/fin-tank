import type {
  LedgerMemberRole,
  PortfolioMember,
} from "@/shared/model/finance/types";
import { canManageInvites, canWriteSharedContainer } from "@/shared/sharing";

export function portfolioMembersFor(
  members: PortfolioMember[] | undefined,
  bookId: string,
): PortfolioMember[] {
  return (members || []).filter((m) => m.book_id === bookId);
}

export function isMultiMemberPortfolioBook(
  members: PortfolioMember[] | undefined,
  bookId: string,
): boolean {
  return portfolioMembersFor(members, bookId).length >= 2;
}

export function myPortfolioRole(
  members: PortfolioMember[] | undefined,
  bookId: string,
  userId: string | null | undefined,
  ownerUserId?: string | null,
): LedgerMemberRole | null {
  if (!userId) return null;
  const mine = portfolioMembersFor(members, bookId).find(
    (m) => m.user_id === userId,
  );
  if (mine) return mine.role;
  if (ownerUserId && ownerUserId === userId) return "owner";
  if (portfolioMembersFor(members, bookId).length === 0) return "owner";
  return null;
}

export function canEditPortfolioBook(
  members: PortfolioMember[] | undefined,
  bookId: string,
  userId: string | null | undefined,
  ownerUserId?: string | null,
  sharingPaused?: 0 | 1,
  status?: string | null,
): boolean {
  const role = myPortfolioRole(members, bookId, userId, ownerUserId);
  if (!role) return false;
  return canWriteSharedContainer(role, {
    status,
    sharing_paused: sharingPaused,
  });
}

export function canManagePortfolioBook(
  members: PortfolioMember[] | undefined,
  bookId: string,
  userId: string | null | undefined,
  ownerUserId?: string | null,
): boolean {
  const role = myPortfolioRole(members, bookId, userId, ownerUserId);
  return role !== null && canManageInvites(role);
}

export function portfolioMemberLabel(m: PortfolioMember): string {
  const nick = (m.nickname || "").trim();
  if (nick) return nick;
  return m.user_id.slice(0, 10);
}

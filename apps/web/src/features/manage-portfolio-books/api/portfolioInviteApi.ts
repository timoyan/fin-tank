import type {
  PortfolioMember,
  PortfolioParticipant,
} from "@/shared/model/finance/types";
import {
  createSharingContainerApi,
  type SharingInviteRow,
} from "@/shared/sharing/containerApi";

const apiSurface = createSharingContainerApi<
  PortfolioMember,
  PortfolioParticipant
>("portfolio", {
  loadMembers: "無法載入投資簿成員",
  createInvite: "建立邀請失敗",
  loadInvites: "無法載入邀請",
  revoke: "撤銷失敗",
  accept: "接受邀請失敗",
  changeRole: "變更角色失敗",
  removeMember: "移除成員失敗",
  loadParticipants: "無法載入訪客",
  createParticipant: "新增訪客失敗",
  renameParticipant: "重新命名失敗",
  removeParticipant: "移除訪客失敗",
});

export type PortfolioInviteRow = SharingInviteRow & { book_id: string };

export async function fetchPortfolioMembers(
  bookId: string,
): Promise<PortfolioMember[]> {
  return apiSurface.fetchMembers(bookId);
}

export async function createPortfolioInvite(
  bookId: string,
  opts?: { email?: string; role?: "editor" | "viewer"; max_uses?: number },
): Promise<{ invite: PortfolioInviteRow; token: string }> {
  const res = await apiSurface.createInvite(bookId, opts);
  return res as { invite: PortfolioInviteRow; token: string };
}

export async function listPortfolioInvites(
  bookId: string,
): Promise<PortfolioInviteRow[]> {
  return (await apiSurface.listInvites(bookId)) as PortfolioInviteRow[];
}

export async function revokePortfolioInvite(
  bookId: string,
  inviteId: string,
): Promise<void> {
  return apiSurface.revokeInvite(bookId, inviteId);
}

export async function acceptPortfolioInvite(
  token: string,
): Promise<{ book_id: string; role: string; already_member?: boolean }> {
  return (await apiSurface.acceptInvite(token)) as {
    book_id: string;
    role: string;
    already_member?: boolean;
  };
}

export async function updatePortfolioMemberRole(
  bookId: string,
  userId: string,
  role: "editor" | "viewer",
): Promise<void> {
  return apiSurface.updateMemberRole(bookId, userId, role);
}

export async function removePortfolioMember(
  bookId: string,
  userId: string,
): Promise<void> {
  return apiSurface.removeMember(bookId, userId);
}

export async function fetchPortfolioParticipants(
  bookId: string,
): Promise<PortfolioParticipant[]> {
  return apiSurface.fetchParticipants(bookId);
}

export async function createPortfolioParticipant(
  bookId: string,
  displayName: string,
): Promise<PortfolioParticipant> {
  return apiSurface.createParticipant(bookId, displayName);
}

export async function renamePortfolioParticipant(
  bookId: string,
  participantId: string,
  displayName: string,
): Promise<PortfolioParticipant> {
  return apiSurface.renameParticipant(bookId, participantId, displayName);
}

export async function removePortfolioParticipant(
  bookId: string,
  participantId: string,
): Promise<void> {
  return apiSurface.removeParticipant(bookId, participantId);
}

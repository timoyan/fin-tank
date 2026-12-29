import { i18n } from "@/shared/i18n";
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
  get loadMembers() {
    return i18n.t("portfolioBooks:api.loadMembers");
  },
  get createInvite() {
    return i18n.t("portfolioBooks:api.createInvite");
  },
  get loadInvites() {
    return i18n.t("portfolioBooks:api.loadInvites");
  },
  get revoke() {
    return i18n.t("portfolioBooks:api.revoke");
  },
  get accept() {
    return i18n.t("common:inviteAccept.bookFailed");
  },
  get changeRole() {
    return i18n.t("portfolioBooks:api.changeRole");
  },
  get removeMember() {
    return i18n.t("portfolioBooks:api.removeMember");
  },
  get loadParticipants() {
    return i18n.t("portfolioBooks:api.loadParticipants");
  },
  get createParticipant() {
    return i18n.t("portfolioBooks:api.createParticipant");
  },
  get renameParticipant() {
    return i18n.t("portfolioBooks:api.renameParticipant");
  },
  get removeParticipant() {
    return i18n.t("portfolioBooks:api.removeParticipant");
  },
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

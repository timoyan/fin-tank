import { i18n } from "@/shared/i18n";
import type {
  LedgerMember,
  LedgerParticipant,
} from "@/shared/model/finance/types";
import {
  createSharingContainerApi,
  type SharingInviteRow,
} from "@/shared/sharing/containerApi";

const apiSurface = createSharingContainerApi<LedgerMember, LedgerParticipant>(
  "ledger",
  {
    get loadMembers() {
      return i18n.t("share:api.loadMembers");
    },
    get createInvite() {
      return i18n.t("share:api.createInvite");
    },
    get loadInvites() {
      return i18n.t("share:api.loadInvites");
    },
    get revoke() {
      return i18n.t("share:api.revoke");
    },
    get accept() {
      return i18n.t("common:inviteAccept.ledgerFailed");
    },
    get changeRole() {
      return i18n.t("share:api.changeRole");
    },
    get removeMember() {
      return i18n.t("share:api.removeMember");
    },
    get loadParticipants() {
      return i18n.t("share:api.loadParticipants");
    },
    get createParticipant() {
      return i18n.t("share:api.createParticipant");
    },
    get renameParticipant() {
      return i18n.t("share:api.renameParticipant");
    },
    get removeParticipant() {
      return i18n.t("share:api.removeParticipant");
    },
  },
);

export type LedgerInviteRow = SharingInviteRow & { ledger_id: string };

export async function fetchLedgerMembers(
  ledgerId: string,
): Promise<LedgerMember[]> {
  return apiSurface.fetchMembers(ledgerId);
}

export async function createLedgerInvite(
  ledgerId: string,
  opts?: { email?: string; role?: "editor" | "viewer"; max_uses?: number },
): Promise<{ invite: LedgerInviteRow; token: string }> {
  const res = await apiSurface.createInvite(ledgerId, opts);
  return res as { invite: LedgerInviteRow; token: string };
}

export async function listLedgerInvites(
  ledgerId: string,
): Promise<LedgerInviteRow[]> {
  return (await apiSurface.listInvites(ledgerId)) as LedgerInviteRow[];
}

export async function revokeLedgerInvite(
  ledgerId: string,
  inviteId: string,
): Promise<void> {
  return apiSurface.revokeInvite(ledgerId, inviteId);
}

export async function acceptLedgerInvite(
  token: string,
): Promise<{ ledger_id: string; role: string; already_member?: boolean }> {
  return (await apiSurface.acceptInvite(token)) as {
    ledger_id: string;
    role: string;
    already_member?: boolean;
  };
}

export async function updateLedgerMemberRole(
  ledgerId: string,
  userId: string,
  role: "editor" | "viewer",
): Promise<void> {
  return apiSurface.updateMemberRole(ledgerId, userId, role);
}

export async function removeLedgerMember(
  ledgerId: string,
  userId: string,
): Promise<void> {
  return apiSurface.removeMember(ledgerId, userId);
}

export async function fetchLedgerParticipants(
  ledgerId: string,
): Promise<LedgerParticipant[]> {
  return apiSurface.fetchParticipants(ledgerId);
}

export async function createLedgerParticipant(
  ledgerId: string,
  displayName: string,
): Promise<LedgerParticipant> {
  return apiSurface.createParticipant(ledgerId, displayName);
}

export async function renameLedgerParticipant(
  ledgerId: string,
  participantId: string,
  displayName: string,
): Promise<LedgerParticipant> {
  return apiSurface.renameParticipant(ledgerId, participantId, displayName);
}

export async function removeLedgerParticipant(
  ledgerId: string,
  participantId: string,
): Promise<void> {
  return apiSurface.removeParticipant(ledgerId, participantId);
}

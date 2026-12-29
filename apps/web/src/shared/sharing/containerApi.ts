import { api } from "@/shared/api/apiClient";
import { apiErr } from "@/shared/api/apiErr";
import type { LedgerMemberRole } from "@/shared/model/finance/types";
import { sharingContainerPath, sharingInviteAcceptPath } from "./httpPaths";
import type { SharedContainerKind } from "./types";

export type SharingInviteRow = {
  id: string;
  email: string | null;
  role: LedgerMemberRole;
  status: string;
  max_uses: number;
  use_count: number;
  expires_at: number;
  created_by: string;
  accepted_by: string | null;
  revoked_by: string | null;
  created_at: number;
  updated_at: number;
  ledger_id?: string;
  book_id?: string;
};

export type SharingContainerApiLabels = {
  loadMembers: string;
  createInvite: string;
  loadInvites: string;
  revoke: string;
  accept: string;
  changeRole: string;
  removeMember: string;
  loadParticipants: string;
  createParticipant: string;
  renameParticipant: string;
  removeParticipant: string;
};

export type InviteCreateOpts = {
  email?: string;
  role?: "editor" | "viewer";
  max_uses?: number;
};

export function createSharingContainerApi<TMember, TParticipant>(
  kind: SharedContainerKind,
  labels: SharingContainerApiLabels,
) {
  return {
    async fetchMembers(containerId: string): Promise<TMember[]> {
      try {
        const data = await api
          .get(sharingContainerPath(kind, containerId, "members"))
          .json<{ members: TMember[] }>();
        return data.members || [];
      } catch (e) {
        return apiErr(e, labels.loadMembers);
      }
    },

    async createInvite(
      containerId: string,
      opts?: InviteCreateOpts,
    ): Promise<{ invite: SharingInviteRow; token: string }> {
      try {
        return await api
          .post(sharingContainerPath(kind, containerId, "invites"), {
            json: {
              email: opts?.email || null,
              role: opts?.role || "editor",
              max_uses: opts?.max_uses ?? 1,
            },
          })
          .json();
      } catch (e) {
        return apiErr(e, labels.createInvite);
      }
    },

    async listInvites(containerId: string): Promise<SharingInviteRow[]> {
      try {
        const data = await api
          .get(sharingContainerPath(kind, containerId, "invites"))
          .json<{ invites: SharingInviteRow[] }>();
        return data.invites || [];
      } catch (e) {
        return apiErr(e, labels.loadInvites);
      }
    },

    async revokeInvite(containerId: string, inviteId: string): Promise<void> {
      try {
        await api
          .post(
            `${sharingContainerPath(kind, containerId, "invites")}/${encodeURIComponent(inviteId)}/revoke`,
          )
          .json();
      } catch (e) {
        return apiErr(e, labels.revoke);
      }
    },

    async acceptInvite(token: string): Promise<Record<string, unknown>> {
      try {
        return await api
          .post(sharingInviteAcceptPath(kind), { json: { token } })
          .json();
      } catch (e) {
        return apiErr(e, labels.accept);
      }
    },

    async updateMemberRole(
      containerId: string,
      userId: string,
      role: "editor" | "viewer",
    ): Promise<void> {
      try {
        await api
          .patch(sharingContainerPath(kind, containerId, "members"), {
            json: { user_id: userId, role },
          })
          .json();
      } catch (e) {
        return apiErr(e, labels.changeRole);
      }
    },

    async removeMember(containerId: string, userId: string): Promise<void> {
      try {
        await api
          .delete(
            `${sharingContainerPath(kind, containerId, "members")}?user_id=${encodeURIComponent(userId)}`,
          )
          .json();
      } catch (e) {
        return apiErr(e, labels.removeMember);
      }
    },

    async fetchParticipants(containerId: string): Promise<TParticipant[]> {
      try {
        const data = await api
          .get(sharingContainerPath(kind, containerId, "participants"))
          .json<{ participants: TParticipant[] }>();
        return data.participants || [];
      } catch (e) {
        return apiErr(e, labels.loadParticipants);
      }
    },

    async createParticipant(
      containerId: string,
      displayName: string,
    ): Promise<TParticipant> {
      try {
        const data = await api
          .post(sharingContainerPath(kind, containerId, "participants"), {
            json: { display_name: displayName },
          })
          .json<{ participant: TParticipant }>();
        return data.participant;
      } catch (e) {
        return apiErr(e, labels.createParticipant);
      }
    },

    async renameParticipant(
      containerId: string,
      participantId: string,
      displayName: string,
    ): Promise<TParticipant> {
      try {
        const data = await api
          .patch(
            `${sharingContainerPath(kind, containerId, "participants")}/${encodeURIComponent(participantId)}`,
            { json: { display_name: displayName } },
          )
          .json<{ participant: TParticipant }>();
        return data.participant;
      } catch (e) {
        return apiErr(e, labels.renameParticipant);
      }
    },

    async removeParticipant(
      containerId: string,
      participantId: string,
    ): Promise<void> {
      try {
        await api.delete(
          `${sharingContainerPath(kind, containerId, "participants")}/${encodeURIComponent(participantId)}`,
        );
      } catch (e) {
        return apiErr(e, labels.removeParticipant);
      }
    },
  };
}

export type SharingContainerApi<TMember, TParticipant> = ReturnType<
  typeof createSharingContainerApi<TMember, TParticipant>
>;

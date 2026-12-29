import { useQueryClient } from "@tanstack/react-query";
import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "@/shared/lib/errorMessage";
import type { SharingInviteRow } from "./containerApi";

export type ShareMembersControllerLabels = {
  refreshFailed: string;
  inviteCreated: string;
  createInviteFailed: string;
  revoked: string;
  revokeFailed: string;
  roleChangeFailed: string;
  removeFailed: string;
  guestAdded: string;
  addGuestFailed: string;
  renameGuestFailed: string;
  removeGuestFailed: string;
  copied: string;
  copyManual: string;
  confirmRevoke: string;
  confirmRemoveMember: string;
  confirmRemoveGuest: string;
  renamePrompt: string;
};

export type ShareMembersControllerAdapter<
  TMember extends { user_id: string },
  TParticipant = unknown,
> = {
  containerId: string;
  isOwner: boolean;
  embedded: boolean;
  userId: string | undefined;
  mergedMembers: TMember[];
  labels: ShareMembersControllerLabels;
  ensureSynced: (
    containerId: string,
    userId: string | undefined,
  ) => Promise<void>;
  fetchMembers: (containerId: string) => Promise<TMember[]>;
  fetchParticipants: (containerId: string) => Promise<TParticipant[]>;
  listInvites: (containerId: string) => Promise<SharingInviteRow[]>;
  createInvite: (
    containerId: string,
    opts: { email?: string; role?: "editor" | "viewer" },
  ) => Promise<{ token: string }>;
  revokeInvite: (containerId: string, inviteId: string) => Promise<void>;
  updateMemberRole: (
    containerId: string,
    userId: string,
    role: "editor" | "viewer",
  ) => Promise<void>;
  removeMember: (containerId: string, userId: string) => Promise<void>;
  createParticipant: (
    containerId: string,
    name: string,
  ) => Promise<TParticipant>;
  renameParticipant: (
    containerId: string,
    participantId: string,
    name: string,
  ) => Promise<TParticipant>;
  removeParticipant: (
    containerId: string,
    participantId: string,
  ) => Promise<void>;
  replaceMembers: (containerId: string, list: TMember[]) => void;
  replaceParticipants: (containerId: string, list: TParticipant[]) => void;
  membersQueryKey: readonly unknown[];
  participantsQueryKey: readonly unknown[];
  buildInviteUrl: (token: string) => string;
};

export function useShareMembersController<
  TMember extends { user_id: string },
  TParticipant = unknown,
>(adapter: ShareMembersControllerAdapter<TMember, TParticipant>) {
  const { containerId, isOwner, embedded, userId } = adapter;
  // ponytail: adapter fns/keys often recreated each render; ref keeps refresh stable
  const adapterRef = useRef(adapter);
  adapterRef.current = adapter;

  const queryClient = useQueryClient();
  const [invites, setInvites] = useState<SharingInviteRow[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"editor" | "viewer">("editor");
  const [guestName, setGuestName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [open, setOpen] = useState(embedded);
  const isExpanded = embedded || open;

  const refresh = useCallback(async () => {
    const a = adapterRef.current;
    try {
      if (isOwner) {
        await a.ensureSynced(containerId, userId);
      }
      const [list, parts] = await Promise.all([
        a.fetchMembers(containerId),
        a.fetchParticipants(containerId),
      ]);
      a.replaceMembers(containerId, list);
      a.replaceParticipants(containerId, parts);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: a.membersQueryKey }),
        queryClient.invalidateQueries({ queryKey: a.participantsQueryKey }),
      ]);
      if (isOwner) {
        setInvites(await a.listInvites(containerId));
      }
    } catch (e) {
      console.warn("refresh members failed", e);
      setMsg(errorMessage(e, a.labels.refreshFailed));
    }
  }, [queryClient, containerId, isOwner, userId]);

  useEffect(() => {
    if (!isExpanded) return;
    void refresh();
  }, [isExpanded, refresh]);

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const a = adapterRef.current;
    if (!a.isOwner) return;
    setBusy(true);
    setMsg(null);
    setCreatedToken(null);
    setInviteUrl(null);
    try {
      await a.ensureSynced(a.containerId, a.userId);
      const res = await a.createInvite(a.containerId, {
        email: email.trim() || undefined,
        role,
      });
      setCreatedToken(res.token);
      setInviteUrl(a.buildInviteUrl(res.token));
      setMsg(a.labels.inviteCreated);
      setEmail("");
      setInvites(await a.listInvites(a.containerId));
    } catch (err) {
      setMsg(errorMessage(err, a.labels.createInviteFailed));
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (inviteId: string) => {
    const a = adapterRef.current;
    if (!window.confirm(a.labels.confirmRevoke)) return;
    setBusy(true);
    try {
      await a.revokeInvite(a.containerId, inviteId);
      setInvites(await a.listInvites(a.containerId));
      setMsg(a.labels.revoked);
    } catch (err) {
      setMsg(errorMessage(err, a.labels.revokeFailed));
    } finally {
      setBusy(false);
    }
  };

  const handleRoleChange = async (
    memberUserId: string,
    next: "editor" | "viewer",
  ) => {
    const a = adapterRef.current;
    setBusy(true);
    try {
      await a.updateMemberRole(a.containerId, memberUserId, next);
      await refresh();
    } catch (err) {
      setMsg(errorMessage(err, a.labels.roleChangeFailed));
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (memberUserId: string) => {
    const a = adapterRef.current;
    if (!window.confirm(a.labels.confirmRemoveMember)) return;
    setBusy(true);
    try {
      queryClient.setQueryData(
        a.membersQueryKey,
        (prev: TMember[] | undefined) =>
          (prev || a.mergedMembers).filter((m) => m.user_id !== memberUserId),
      );
      a.replaceMembers(
        a.containerId,
        a.mergedMembers.filter((m) => m.user_id !== memberUserId),
      );
      await a.removeMember(a.containerId, memberUserId);
      await refresh();
    } catch (err) {
      setMsg(errorMessage(err, a.labels.removeFailed));
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleAddGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    const a = adapterRef.current;
    if (!a.isOwner) return;
    const name = guestName.trim();
    if (!name) return;
    setBusy(true);
    setMsg(null);
    try {
      await a.ensureSynced(a.containerId, a.userId);
      await a.createParticipant(a.containerId, name);
      setGuestName("");
      await refresh();
      setMsg(a.labels.guestAdded);
    } catch (err) {
      setMsg(errorMessage(err, a.labels.addGuestFailed));
    } finally {
      setBusy(false);
    }
  };

  const handleRenameGuest = async (participantId: string, current: string) => {
    const a = adapterRef.current;
    if (!a.isOwner) return;
    const next = window.prompt(a.labels.renamePrompt, current);
    if (next == null) return;
    const name = next.trim();
    if (!name || name === current) return;
    setBusy(true);
    try {
      await a.renameParticipant(a.containerId, participantId, name);
      await refresh();
    } catch (err) {
      setMsg(errorMessage(err, a.labels.renameGuestFailed));
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveGuest = async (participantId: string) => {
    const a = adapterRef.current;
    if (!window.confirm(a.labels.confirmRemoveGuest)) return;
    setBusy(true);
    try {
      await a.removeParticipant(a.containerId, participantId);
      await refresh();
    } catch (err) {
      setMsg(errorMessage(err, a.labels.removeGuestFailed));
    } finally {
      setBusy(false);
    }
  };

  const copyToken = async () => {
    const a = adapterRef.current;
    const text = inviteUrl || createdToken;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setMsg(a.labels.copied);
    } catch {
      setMsg(a.labels.copyManual);
    }
  };

  return {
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
    isExpanded,
    refresh,
    handleCreateInvite,
    handleRevoke,
    handleRoleChange,
    handleRemove,
    handleAddGuest,
    handleRenameGuest,
    handleRemoveGuest,
    copyToken,
  };
}

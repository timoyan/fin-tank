import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { FormEvent, ReactNode } from "react";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { useShareMembersController } from "./useShareMembersController";

function wrapper(client: QueryClient) {
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
}

describe("useShareMembersController", () => {
  it("builds invite URL via adapter on create", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const createInvite = vi.fn().mockResolvedValue({ token: "TOK" });
    const listInvites = vi.fn().mockResolvedValue([]);
    const fetchMembers = vi.fn().mockResolvedValue([]);
    const fetchParticipants = vi.fn().mockResolvedValue([]);
    const ensureSynced = vi.fn().mockResolvedValue(undefined);
    const replaceMembers = vi.fn();
    const replaceParticipants = vi.fn();
    const buildInviteUrl = vi.fn((t: string) => `https://x.test?invite=${t}`);

    const { result } = renderHook(
      () =>
        useShareMembersController({
          containerId: "L1",
          isOwner: true,
          embedded: true,
          userId: "u1",
          mergedMembers: [],
          labels: {
            refreshFailed: "rf",
            inviteCreated: "ok",
            createInviteFailed: "cf",
            revoked: "rv",
            revokeFailed: "rvf",
            roleChangeFailed: "rcf",
            removeFailed: "rmf",
            guestAdded: "ga",
            addGuestFailed: "agf",
            renameGuestFailed: "rgf",
            removeGuestFailed: "rmgf",
            copied: "cp",
            copyManual: "cm",
            confirmRevoke: "cr",
            confirmRemoveMember: "crm",
            confirmRemoveGuest: "crg",
            renamePrompt: "rp",
          },
          ensureSynced,
          fetchMembers,
          fetchParticipants,
          listInvites,
          createInvite,
          revokeInvite: vi.fn(),
          updateMemberRole: vi.fn(),
          removeMember: vi.fn(),
          createParticipant: vi.fn(),
          renameParticipant: vi.fn(),
          removeParticipant: vi.fn(),
          replaceMembers,
          replaceParticipants,
          membersQueryKey: ["m"],
          participantsQueryKey: ["p"],
          buildInviteUrl,
        }),
      { wrapper: wrapper(client) },
    );

    await waitFor(() => expect(fetchMembers).toHaveBeenCalled());

    await act(async () => {
      await result.current.handleCreateInvite({
        preventDefault() {},
      } as FormEvent);
    });

    expect(createInvite).toHaveBeenCalled();
    expect(buildInviteUrl).toHaveBeenCalledWith("TOK");
    expect(result.current.inviteUrl).toBe("https://x.test?invite=TOK");
    expect(result.current.msg).toBe("ok");
  });
});

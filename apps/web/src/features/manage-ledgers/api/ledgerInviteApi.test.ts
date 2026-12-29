import { HTTPError } from "ky";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  acceptLedgerInvite,
  createLedgerInvite,
  fetchLedgerMembers,
  listLedgerInvites,
  removeLedgerMember,
  revokeLedgerInvite,
  updateLedgerMemberRole,
} from "@/features/manage-ledgers";

const get = vi.fn();
const post = vi.fn();
const patch = vi.fn();
const del = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
    post: (...args: unknown[]) => post(...args),
    patch: (...args: unknown[]) => patch(...args),
    delete: (...args: unknown[]) => del(...args),
  },
}));

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

function httpError(status: number, body: unknown): HTTPError {
  const request = new Request("http://localhost/api/x", { method: "POST" });
  const response = new Response(JSON.stringify(body), { status });
  return new HTTPError(response, request, { method: "POST" } as never);
}

describe("ledgerInviteApi", () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
    patch.mockReset();
    del.mockReset();
  });

  it("fetchLedgerMembers returns members", async () => {
    get.mockReturnValue(
      jsonChain({
        members: [
          { ledger_id: "l1", user_id: "u1", role: "owner", updated_at: 1 },
        ],
      }),
    );
    await expect(fetchLedgerMembers("l1")).resolves.toEqual([
      { ledger_id: "l1", user_id: "u1", role: "owner", updated_at: 1 },
    ]);
  });

  it("fetchLedgerMembers maps API error message", async () => {
    get.mockReturnValue({
      json: vi.fn().mockRejectedValue(httpError(403, { error: "forbidden" })),
    });
    await expect(fetchLedgerMembers("l1")).rejects.toThrow("forbidden");
  });

  it("createLedgerInvite posts defaults and returns token", async () => {
    post.mockReturnValue(
      jsonChain({
        invite: { id: "inv1", ledger_id: "l1" },
        token: "tok",
      }),
    );
    const res = await createLedgerInvite("l1");
    expect(res.token).toBe("tok");
    expect(post).toHaveBeenCalledWith(
      "ledgers/l1/invites",
      expect.objectContaining({
        json: { email: null, role: "editor", max_uses: 1 },
      }),
    );
  });

  it("listLedgerInvites returns invites array", async () => {
    get.mockReturnValue(jsonChain({ invites: [{ id: "inv1" }] }));
    await expect(listLedgerInvites("l1")).resolves.toEqual([{ id: "inv1" }]);
  });

  it("revoke / accept / update role / remove member call expected paths", async () => {
    post.mockReturnValue(jsonChain({}));
    patch.mockReturnValue(jsonChain({}));
    del.mockReturnValue(jsonChain({}));

    await revokeLedgerInvite("l1", "inv1");
    expect(post).toHaveBeenCalledWith("ledgers/l1/invites/inv1/revoke");

    post.mockReturnValue(
      jsonChain({ ledger_id: "l1", role: "editor", already_member: false }),
    );
    await expect(acceptLedgerInvite("abc")).resolves.toEqual({
      ledger_id: "l1",
      role: "editor",
      already_member: false,
    });
    expect(post).toHaveBeenCalledWith("ledger-invites/accept", {
      json: { token: "abc" },
    });

    await updateLedgerMemberRole("l1", "u2", "viewer");
    expect(patch).toHaveBeenCalledWith(
      "ledgers/l1/members",
      expect.objectContaining({
        json: { user_id: "u2", role: "viewer" },
      }),
    );

    await removeLedgerMember("l1", "u2");
    expect(del).toHaveBeenCalledWith("ledgers/l1/members?user_id=u2");
  });

  it("falls back to default Chinese message for non-Error rejects", async () => {
    post.mockReturnValue({
      json: vi.fn().mockRejectedValue("boom"),
    });
    await expect(createLedgerInvite("l1")).rejects.toThrow("建立邀請失敗");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

import { api } from "@/shared/api/apiClient";
import { createSharingContainerApi } from "./containerApi";

const labels = {
  loadMembers: "load m",
  createInvite: "create i",
  loadInvites: "load i",
  revoke: "rev",
  accept: "acc",
  changeRole: "role",
  removeMember: "rm",
  loadParticipants: "load p",
  createParticipant: "create p",
  renameParticipant: "rename p",
  removeParticipant: "rm p",
};

function chainJson<T>(value: T) {
  return {
    json: vi.fn().mockResolvedValue(value),
  };
}

describe("createSharingContainerApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses ledger paths for members and invites", async () => {
    const apiSurface = createSharingContainerApi("ledger", labels);
    vi.mocked(api.get).mockReturnValue(
      chainJson({ members: [{ user_id: "u1" }] }) as never,
    );
    await apiSurface.fetchMembers("L1");
    expect(api.get).toHaveBeenCalledWith("ledgers/L1/members");

    vi.mocked(api.post).mockReturnValue(
      chainJson({ invite: { id: "i1" }, token: "t" }) as never,
    );
    await apiSurface.createInvite("L1", { role: "viewer" });
    expect(api.post).toHaveBeenCalledWith("ledgers/L1/invites", {
      json: { email: null, role: "viewer", max_uses: 1 },
    });
  });

  it("uses portfolio accept path", async () => {
    const apiSurface = createSharingContainerApi("portfolio", labels);
    vi.mocked(api.post).mockReturnValue(
      chainJson({ book_id: "B1", role: "editor" }) as never,
    );
    await apiSurface.acceptInvite("tok");
    expect(api.post).toHaveBeenCalledWith("portfolio-invites/accept", {
      json: { token: "tok" },
    });
  });
});

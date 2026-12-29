import { HTTPError } from "ky";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createLedgerParticipant,
  fetchLedgerParticipants,
  removeLedgerParticipant,
  renameLedgerParticipant,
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

describe("ledgerParticipantApi", () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
    patch.mockReset();
    del.mockReset();
  });

  it("fetchLedgerParticipants returns list", async () => {
    get.mockReturnValue(
      jsonChain({
        participants: [
          {
            ledger_id: "l1",
            id: "lp_1",
            display_name: "阿明",
            updated_at: 1,
            is_deleted: 0,
          },
        ],
      }),
    );
    await expect(fetchLedgerParticipants("l1")).resolves.toEqual([
      {
        ledger_id: "l1",
        id: "lp_1",
        display_name: "阿明",
        updated_at: 1,
        is_deleted: 0,
      },
    ]);
  });

  it("createLedgerParticipant posts display_name", async () => {
    post.mockReturnValue(
      jsonChain({
        participant: {
          ledger_id: "l1",
          id: "lp_2",
          display_name: "小美",
          updated_at: 2,
          is_deleted: 0,
        },
      }),
    );
    const p = await createLedgerParticipant("l1", "小美");
    expect(p.id).toBe("lp_2");
    expect(post).toHaveBeenCalledWith(
      "ledgers/l1/participants",
      expect.objectContaining({ json: { display_name: "小美" } }),
    );
  });

  it("renameLedgerParticipant patches name", async () => {
    patch.mockReturnValue(
      jsonChain({
        participant: {
          ledger_id: "l1",
          id: "lp_1",
          display_name: "新名",
          updated_at: 3,
          is_deleted: 0,
        },
      }),
    );
    await renameLedgerParticipant("l1", "lp_1", "新名");
    expect(patch).toHaveBeenCalledWith(
      "ledgers/l1/participants/lp_1",
      expect.objectContaining({ json: { display_name: "新名" } }),
    );
  });

  it("removeLedgerParticipant deletes", async () => {
    del.mockReturnValue(jsonChain({ success: true }));
    await removeLedgerParticipant("l1", "lp_1");
    expect(del).toHaveBeenCalledWith("ledgers/l1/participants/lp_1");
  });

  it("maps API error message", async () => {
    get.mockReturnValue({
      json: vi.fn().mockRejectedValue(httpError(403, { error: "Forbidden" })),
    });
    await expect(fetchLedgerParticipants("l1")).rejects.toThrow("Forbidden");
  });
});

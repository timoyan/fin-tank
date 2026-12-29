import { beforeEach, describe, expect, it, vi } from "vitest";
import { ensureLedgerSynced } from "@/features/manage-ledgers";
import { useFinanceStore } from "@/shared/model/finance/store";
import type { Ledger, LedgerMember } from "@/shared/model/finance/types";

const get = vi.fn();
const post = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
    post: (...args: unknown[]) => post(...args),
  },
}));

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

const ownerLedger: Ledger = {
  id: "led1",
  name: "旅遊",
  start_date: "2026-01-01",
  end_date: null,
  note: "",
  status: "open",
  owner_user_id: "owner1",
  sharing_paused: 0,
  sharing_paused_at: null,
  updated_at: 1,
  is_deleted: 0,
};

describe("ensureLedgerSynced", () => {
  beforeEach(() => {
    post.mockReset();
    useFinanceStore.setState({
      ledgers: [ownerLedger],
      ledgerMembers: [] as LedgerMember[],
      ledgerParticipants: [],
    });
  });

  it("throws when ledger missing from store and GET", async () => {
    useFinanceStore.setState({ ledgers: [] });
    get.mockReturnValue(jsonChain({ ledgers: [] }));
    await expect(ensureLedgerSynced("led1", "owner1")).rejects.toThrow(
      "找不到此共享帳本",
    );
    expect(post).not.toHaveBeenCalled();
  });

  it("no-ops when ledger only on GET (RQ/slim store)", async () => {
    useFinanceStore.setState({ ledgers: [] });
    get.mockReturnValue(
      jsonChain({ ledgers: [{ id: "led1", is_deleted: 0 }] }),
    );
    await ensureLedgerSynced("led1", "owner1");
    expect(get).toHaveBeenCalledWith("ledgers");
    expect(post).not.toHaveBeenCalled();
  });

  it("no-ops for non-owner (shared member)", async () => {
    useFinanceStore.setState({
      ledgerMembers: [
        {
          ledger_id: "led1",
          user_id: "editor1",
          role: "editor",
          updated_at: 1,
        },
      ],
    });
    await ensureLedgerSynced("led1", "editor1");
    expect(post).not.toHaveBeenCalled();
  });

  it("pushes ledger for owner and succeeds", async () => {
    post.mockReturnValue(jsonChain({ success: true, rejected: [] }));
    await ensureLedgerSynced("led1", "owner1");
    expect(post).toHaveBeenCalledWith(
      "sync",
      expect.objectContaining({
        json: expect.objectContaining({
          changes: { ledgers: [ownerLedger] },
        }),
      }),
    );
  });

  it("throws when ledgers push is rejected", async () => {
    post.mockReturnValue(
      jsonChain({
        success: true,
        rejected: [{ entity: "ledgers", id: "led1", reason: "conflict" }],
      }),
    );
    await expect(ensureLedgerSynced("led1", "owner1")).rejects.toThrow(
      "共享帳本同步失敗：conflict",
    );
  });

  it("throws when success is false", async () => {
    post.mockReturnValue(jsonChain({ success: false }));
    await expect(ensureLedgerSynced("led1", "owner1")).rejects.toThrow(
      "共享帳本同步失敗，請稍候再試",
    );
  });
});

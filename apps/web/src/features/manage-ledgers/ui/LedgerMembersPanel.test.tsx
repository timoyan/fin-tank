import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLocale } from "@/shared/i18n";
import { setPersonalReadsReady } from "@/shared/lib/personalReadsGate";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";
import { withQueryClient } from "@/test/withQueryClient";
import LedgerMembersPanel from "./LedgerMembersPanel";

const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

vi.mock("../api/ensureLedgerSynced", () => ({
  ensureLedgerSynced: vi.fn(async () => undefined),
}));

vi.mock("../api/ledgerInviteApi", () => ({
  fetchLedgerMembers: vi.fn(async () => []),
  listLedgerInvites: vi.fn(async () => []),
  createLedgerInvite: vi.fn(),
  removeLedgerMember: vi.fn(),
  revokeLedgerInvite: vi.fn(),
  updateLedgerMemberRole: vi.fn(),
}));

vi.mock("../api/ledgerParticipantApi", () => ({
  fetchLedgerParticipants: vi.fn(async () => []),
  createLedgerParticipant: vi.fn(),
  removeLedgerParticipant: vi.fn(),
  renameLedgerParticipant: vi.fn(),
}));

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

describe("LedgerMembersPanel", () => {
  afterEach(() => {
    cleanup();
    setPersonalReadsReady(false);
  });

  beforeEach(() => {
    setPersonalReadsReady(true);
    get.mockReset();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      // Empty member／participant store — roster must come from dedicated GETs.
      ledgers: [
        {
          id: "led-1",
          name: "旅遊",
          start_date: "2026-01-01",
          end_date: null,
          note: null,
          status: "open",
          owner_user_id: "u1",
          sharing_paused: 0,
          sharing_paused_at: null,
          is_deleted: 0,
          updated_at: 1,
        },
      ],
      ledgerMembers: [],
      ledgerParticipants: [],
    });

    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p === "ledgers") {
        return jsonChain({
          ledgers: [
            {
              id: "led-1",
              name: "旅遊",
              start_date: "2026-01-01",
              end_date: null,
              note: null,
              status: "open",
              owner_user_id: "u1",
              sharing_paused: 0,
              sharing_paused_at: null,
              is_deleted: 0,
              updated_at: 1,
            },
          ],
        });
      }
      if (p.includes("/members")) {
        return jsonChain({
          members: [
            {
              ledger_id: "led-1",
              user_id: "u1",
              role: "owner",
              nickname: "甲主",
              updated_at: 1,
            },
            {
              ledger_id: "led-1",
              user_id: "u2",
              role: "editor",
              nickname: "乙編",
              updated_at: 1,
            },
          ],
        });
      }
      if (p.includes("/participants")) {
        return jsonChain({
          participants: [
            {
              id: "part-1",
              ledger_id: "led-1",
              display_name: "訪客丙",
              linked_user_id: null,
              updated_at: 1,
              is_deleted: 0,
            },
          ],
        });
      }
      return jsonChain({});
    });
  });

  it("shows roster from shared member reads when store is empty (SC-004)", async () => {
    render(
      withQueryClient(
        <LedgerMembersPanel
          ledgerId="led-1"
          user={{
            id: "u1",
            email: "a@b.c",
            nickname: "甲主",
          }}
          embedded
        />,
      ),
    );

    await waitFor(() => {
      // React StrictMode can mount twice; assert presence via AllBy.
      expect(screen.getAllByText("甲主").length).toBeGreaterThan(0);
      expect(screen.getAllByText("乙編").length).toBeGreaterThan(0);
      expect(screen.getAllByText("訪客丙").length).toBeGreaterThan(0);
    });
  });

  it("switches panel labels live to en while preserving member and guest names verbatim", async () => {
    render(
      withQueryClient(
        <LedgerMembersPanel
          ledgerId="led-1"
          user={{
            id: "u1",
            email: "a@b.c",
            nickname: "甲主",
          }}
          embedded
        />,
      ),
    );

    await waitFor(() => {
      expect(screen.getByText("分攤對象")).toBeInTheDocument();
      expect(screen.getAllByText("訪客丙").length).toBeGreaterThan(0);
    });

    await act(async () => {
      await setLocale("en");
    });

    expect(screen.getByText("Split parties")).toBeInTheDocument();
    expect(screen.getByText("Members")).toBeInTheDocument();
    expect(screen.getByText("Create invite")).toBeInTheDocument();
    // User-authored names stay verbatim
    expect(screen.getAllByText("甲主").length).toBeGreaterThan(0);
    expect(screen.getAllByText("乙編").length).toBeGreaterThan(0);
    expect(screen.getAllByText("訪客丙").length).toBeGreaterThan(0);
  });
});

import { cleanup, render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useInviteAcceptOnLoad } from "@/app/useInviteAcceptOnLoad";
import { setLocale } from "@/shared/i18n";

const acceptLedgerInvite = vi.fn();
const acceptPortfolioInvite = vi.fn();
const logoutRequest = vi.fn();

vi.mock("@/features/manage-ledgers", () => ({
  acceptLedgerInvite: (...args: unknown[]) => acceptLedgerInvite(...args),
}));

vi.mock("@/features/manage-portfolio-books", () => ({
  acceptPortfolioInvite: (...args: unknown[]) => acceptPortfolioInvite(...args),
}));

vi.mock("@/shared/auth/authApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/shared/auth/authApi")>();
  return {
    ...actual,
    logoutRequest: (...args: unknown[]) => logoutRequest(...args),
  };
});

function Harness({ triggerSync }: { triggerSync: (scope?: string) => void }) {
  useInviteAcceptOnLoad(triggerSync);
  return null;
}

describe("useInviteAcceptOnLoad", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    acceptLedgerInvite.mockReset();
    acceptPortfolioInvite.mockReset();
    logoutRequest.mockReset();
    vi.spyOn(window, "alert").mockImplementation(() => {});
  });

  it("accepts a ledger invite once per mount", async () => {
    acceptLedgerInvite.mockResolvedValue({
      ledger_id: "l1",
      role: "editor",
    });
    const triggerSync = vi.fn();
    const { rerender } = render(
      <MemoryRouter initialEntries={["/?invite=tok-ledger"]}>
        <Harness triggerSync={triggerSync} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(acceptLedgerInvite).toHaveBeenCalledTimes(1);
    });
    expect(acceptLedgerInvite).toHaveBeenCalledWith("tok-ledger");
    expect(triggerSync).toHaveBeenCalledWith("all");

    rerender(
      <MemoryRouter initialEntries={["/?invite=tok-ledger"]}>
        <Harness triggerSync={triggerSync} />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(acceptLedgerInvite).toHaveBeenCalledTimes(1);
    });
  });

  it("accepts a portfolio invite once per mount", async () => {
    acceptPortfolioInvite.mockResolvedValue({
      book_id: "b1",
      role: "editor",
    });
    const triggerSync = vi.fn();
    const { rerender } = render(
      <MemoryRouter initialEntries={["/?bookInvite=tok-book"]}>
        <Harness triggerSync={triggerSync} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(acceptPortfolioInvite).toHaveBeenCalledTimes(1);
    });
    expect(acceptPortfolioInvite).toHaveBeenCalledWith("tok-book");
    expect(triggerSync).toHaveBeenCalledWith("all");

    rerender(
      <MemoryRouter initialEntries={["/?bookInvite=tok-book"]}>
        <Harness triggerSync={triggerSync} />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(acceptPortfolioInvite).toHaveBeenCalledTimes(1);
    });
  });

  it("does not logout when accept fails", async () => {
    acceptLedgerInvite.mockRejectedValue(new Error("邀請無效"));
    const triggerSync = vi.fn();
    render(
      <MemoryRouter initialEntries={["/?invite=bad"]}>
        <Harness triggerSync={triggerSync} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(window.alert).toHaveBeenCalled();
    });
    expect(logoutRequest).not.toHaveBeenCalled();
    expect(triggerSync).not.toHaveBeenCalled();
  });

  it("alerts localized messages in en for ledger and portfolio book invites", async () => {
    await setLocale("en");
    acceptLedgerInvite.mockResolvedValue({
      ledger_id: "l1",
      role: "editor",
      already_member: true,
    });
    const triggerSync = vi.fn();
    render(
      <MemoryRouter initialEntries={["/?invite=tok-en"]}>
        <Harness triggerSync={triggerSync} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(window.alert).toHaveBeenCalledWith(
        "You are already a member of this shared ledger",
      );
    });

    cleanup();
    acceptPortfolioInvite.mockResolvedValue({
      book_id: "b1",
      role: "editor",
      already_member: false,
    });
    render(
      <MemoryRouter initialEntries={["/?bookInvite=tok-en-book"]}>
        <Harness triggerSync={triggerSync} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(window.alert).toHaveBeenCalledWith(
        "Joined portfolio book. Syncing…",
      );
    });
  });
});

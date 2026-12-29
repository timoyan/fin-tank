/**
 * Sync push permission decisions (pure).
 * LWW itself stays in SQL (`WHERE excluded.updated_at > …`).
 */

import { authorize, userSessionFromAuthUser } from "#fn/authz";
import {
  isLedgerClosed,
  isLedgerRole,
  type LedgerRole,
  roleAtLeast,
} from "./ledgers";
import {
  isPortfolioBookClosed,
  isPortfolioRole,
  type PortfolioRole,
  portfolioRoleAtLeast,
} from "./portfolioBooks";

const SYNC_SYSTEM_SESSION = userSessionFromAuthUser({
  id: "",
  email: "",
  nickname: "",
});

function authorizeSharedWrite(
  containerKind: "ledger" | "portfolio_book",
  role: LedgerRole | PortfolioRole | null,
  container: { sharing_paused?: number | null; status?: string | null },
) {
  return authorize(SYNC_SYSTEM_SESSION, "shared.write", {
    kind: "shared_container",
    containerKind,
    containerId: "",
    role,
    status: container.status,
    sharingPaused: container.sharing_paused,
  });
}

export type SyncDecision =
  | { action: "allow" }
  | { action: "skip" }
  | { action: "reject"; reason: string };

export function asRole(v: unknown): LedgerRole {
  if (isLedgerRole(v)) return v;
  return "viewer";
}

export type LedgerSnapshot = {
  sharing_paused?: number | null;
  sharing_paused_at?: number | null;
  status?: string | null;
};

/** Existing-ledger update path (create/owner-missing handled by caller). */
export function decideLedgerUpdate(opts: {
  role: LedgerRole;
  existing: LedgerSnapshot;
  isDeleted: boolean;
  /** Incoming status normalized to closed */
  closing: boolean;
}): SyncDecision {
  const existingClosed = isLedgerClosed(opts.existing);
  if (opts.isDeleted || opts.closing) {
    if (opts.role !== "owner") {
      return { action: "reject", reason: "only owner can delete or close" };
    }
  } else if (existingClosed) {
    if (opts.role !== "owner") {
      return { action: "reject", reason: "ledger closed" };
    }
  } else if (!roleAtLeast(opts.role, "editor")) {
    return { action: "skip" };
  }

  if (!existingClosed) {
    const decision = authorizeSharedWrite("ledger", opts.role, opts.existing);
    if (!decision.allow && decision.reason === "sharing_paused") {
      return { action: "reject", reason: "sharing paused" };
    }
  }

  return { action: "allow" };
}

/** Owner may set pause fields; others keep server values. */
export function resolveSharingPausedFields(
  role: LedgerRole,
  client: { sharing_paused?: unknown; sharing_paused_at?: unknown },
  existing: LedgerSnapshot,
): { sharingPaused: number; sharingPausedAt: number | null } {
  if (role === "owner") {
    return {
      sharingPaused: client.sharing_paused === 1 ? 1 : 0,
      sharingPausedAt:
        typeof client.sharing_paused_at === "number"
          ? client.sharing_paused_at
          : null,
    };
  }
  return {
    sharingPaused: existing.sharing_paused === 1 ? 1 : 0,
    sharingPausedAt:
      typeof existing.sharing_paused_at === "number"
        ? existing.sharing_paused_at
        : null,
  };
}

export function decideLedgerCategoryWrite(opts: {
  role: LedgerRole;
  ledger: LedgerSnapshot & { is_deleted?: number };
}): SyncDecision {
  if (opts.role !== "owner") {
    return {
      action: "reject",
      reason: "only owner can write ledger categories",
    };
  }
  if (isLedgerClosed(opts.ledger)) {
    return { action: "reject", reason: "ledger closed" };
  }
  return { action: "allow" };
}

/**
 * @param role null = not a member
 */
export function decideLedgerExpenseWrite(opts: {
  role: LedgerRole | null;
  ledger: LedgerSnapshot;
}): SyncDecision {
  const decision = authorizeSharedWrite("ledger", opts.role, opts.ledger);
  if (!decision.allow) {
    if (decision.reason === "not_member") {
      return { action: "reject", reason: "need editor or owner" };
    }
    if (opts.role === "viewer" || decision.reason === "forbidden_role") {
      return { action: "skip" };
    }
    if (decision.reason === "sharing_paused") {
      return { action: "reject", reason: "sharing paused" };
    }
    if (decision.reason === "container_closed") {
      return { action: "reject", reason: "ledger closed" };
    }
    return { action: "reject", reason: "need editor or owner" };
  }
  return { action: "allow" };
}

export function asPortfolioRole(v: unknown): PortfolioRole {
  if (isPortfolioRole(v)) return v;
  return "viewer";
}

export function decidePortfolioBookUpdate(opts: {
  role: PortfolioRole;
  existing: { sharing_paused?: number | null; status?: string | null };
  isDeleted: boolean;
  closing: boolean;
}): SyncDecision {
  const closed = isPortfolioBookClosed(opts.existing);
  if (opts.isDeleted || opts.closing) {
    if (opts.role !== "owner") {
      return { action: "reject", reason: "only owner can delete or close" };
    }
  } else if (closed) {
    if (opts.role !== "owner") {
      return { action: "reject", reason: "portfolio book closed" };
    }
  } else if (!portfolioRoleAtLeast(opts.role, "editor")) {
    return { action: "skip" };
  }
  if (!closed) {
    const decision = authorizeSharedWrite(
      "portfolio_book",
      opts.role,
      opts.existing,
    );
    if (!decision.allow && decision.reason === "sharing_paused") {
      return { action: "reject", reason: "sharing paused" };
    }
  }
  return { action: "allow" };
}

export function decidePortfolioChildWrite(opts: {
  role: PortfolioRole | null;
  book: { sharing_paused?: number | null; status?: string | null };
}): SyncDecision {
  const decision = authorizeSharedWrite("portfolio_book", opts.role, opts.book);
  if (!decision.allow) {
    if (decision.reason === "not_member") {
      return { action: "reject", reason: "need editor or owner" };
    }
    if (opts.role === "viewer" || decision.reason === "forbidden_role") {
      return { action: "skip" };
    }
    if (decision.reason === "container_closed") {
      return { action: "reject", reason: "portfolio book closed" };
    }
    if (decision.reason === "sharing_paused") {
      return { action: "reject", reason: "sharing paused" };
    }
    return { action: "reject", reason: "need editor or owner" };
  }
  return { action: "allow" };
}

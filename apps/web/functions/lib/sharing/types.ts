export type SharedContainerKind = "ledger" | "portfolio";

export type SharedRole = "owner" | "editor" | "viewer";

export type SharedContainerFlags = {
  status?: string | null;
  sharing_paused?: number | null;
};

export type InviteTableName = "ledger_invites" | "portfolio_invites";

export type MemberTableName = "ledger_members" | "portfolio_members";

export type ContainerTableName = "ledgers" | "portfolio_books";

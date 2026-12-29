export type SharedContainerKind = "ledger" | "portfolio";

export type SharedRole = "owner" | "editor" | "viewer";

export type SharedContainerFlags = {
  status?: string | null;
  sharing_paused?: number | null;
};

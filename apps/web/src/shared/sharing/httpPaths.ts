import type { SharedContainerKind } from "./types";

const PREFIX: Record<SharedContainerKind, string> = {
  ledger: "ledgers",
  portfolio: "portfolio-books",
};

export function sharingContainerPath(
  kind: SharedContainerKind,
  id: string,
  suffix: string,
): string {
  return `${PREFIX[kind]}/${encodeURIComponent(id)}/${suffix}`;
}

export function sharingInviteAcceptPath(kind: SharedContainerKind): string {
  return kind === "ledger"
    ? "ledger-invites/accept"
    : "portfolio-invites/accept";
}

/** Shared invite token crypto for ledger + registration invites. */

import { hashToken } from "#fn/authn/session";

/** High-entropy invite token (≥128 bit); returned once on create. */
export function generateInviteToken(): string {
  return [...crypto.getRandomValues(new Uint8Array(32))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hashInviteToken(token: string): Promise<string> {
  return hashToken(token);
}

/**
 * Mirror of `functions/lib/ledgerPushProtocol` for the SPA (cannot import `#fn/*`).
 * Keep shapes in sync when changing the Workers protocol module.
 */

export type LedgerPushServerMessage =
  | { type: "hello"; at: number }
  | { type: "pong"; at: number }
  | { type: "ledger_dirty"; ledgerIds: string[]; at: number }
  | { type: "portfolio_dirty"; bookIds: string[]; at: number }
  | { type: "personal_dirty"; domains: string[]; at: number };

export function parseLedgerPushServerMessage(
  raw: string,
): LedgerPushServerMessage | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const obj = parsed as Record<string, unknown>;
  const type = obj.type;
  if (type === "hello" || type === "pong") {
    const at = typeof obj.at === "number" ? obj.at : Date.now();
    return { type, at };
  }
  if (type === "ledger_dirty") {
    const ids = Array.isArray(obj.ledgerIds)
      ? obj.ledgerIds.filter((id): id is string => typeof id === "string")
      : [];
    const at = typeof obj.at === "number" ? obj.at : Date.now();
    return { type: "ledger_dirty", ledgerIds: ids, at };
  }
  if (type === "portfolio_dirty") {
    const ids = Array.isArray(obj.bookIds)
      ? obj.bookIds.filter((id): id is string => typeof id === "string")
      : [];
    const at = typeof obj.at === "number" ? obj.at : Date.now();
    return { type: "portfolio_dirty", bookIds: ids, at };
  }
  if (type === "personal_dirty") {
    const domains = Array.isArray(obj.domains)
      ? obj.domains.filter((d): d is string => typeof d === "string")
      : [];
    const at = typeof obj.at === "number" ? obj.at : Date.now();
    return { type: "personal_dirty", domains, at };
  }
  return null;
}

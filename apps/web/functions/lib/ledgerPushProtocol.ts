/**
 * Shared ledger push WS message shapes (Pages Function / DO / client mirror).
 * P1: hello／ping／pong；P2+: ledger_dirty.
 */

export type LedgerPushHello = { type: "hello"; at: number };
export type LedgerPushPing = { type: "ping" };
export type LedgerPushPong = { type: "pong"; at: number };
export type LedgerPushDirty = {
  type: "ledger_dirty";
  ledgerIds: string[];
  at: number;
};
export type PortfolioPushDirty = {
  type: "portfolio_dirty";
  bookIds: string[];
  at: number;
};
export type PersonalPushDirty = {
  type: "personal_dirty";
  domains: string[];
  at: number;
};

export type LedgerPushServerMessage =
  | LedgerPushHello
  | LedgerPushPong
  | LedgerPushDirty
  | PortfolioPushDirty
  | PersonalPushDirty;

export type LedgerPushClientMessage = LedgerPushPing;

export function encodeLedgerPushMessage(
  msg: LedgerPushServerMessage | LedgerPushClientMessage,
): string {
  return JSON.stringify(msg);
}

export function parseLedgerPushClientMessage(
  raw: string | ArrayBuffer,
): LedgerPushClientMessage | null {
  const text = typeof raw === "string" ? raw : null;
  if (text == null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const type = (parsed as { type?: unknown }).type;
  if (type === "ping") return { type: "ping" };
  return null;
}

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

export function buildLedgerDirtyMessage(
  ledgerIds: string[],
  at = Date.now(),
): LedgerPushDirty {
  return {
    type: "ledger_dirty",
    ledgerIds: [...new Set(ledgerIds.filter(Boolean))],
    at,
  };
}

export function buildPortfolioDirtyMessage(
  bookIds: string[],
  at = Date.now(),
): PortfolioPushDirty {
  return {
    type: "portfolio_dirty",
    bookIds: [...new Set(bookIds.filter(Boolean))],
    at,
  };
}

export function buildPersonalDirtyMessage(
  domains: string[],
  at = Date.now(),
): PersonalPushDirty {
  return {
    type: "personal_dirty",
    domains: [...new Set(domains.filter(Boolean))],
    at,
  };
}

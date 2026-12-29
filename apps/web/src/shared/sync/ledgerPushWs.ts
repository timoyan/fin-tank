/**
 * Client for `/api/ws` ledger／portfolio push hub (connect／reconnect／app ping).
 * Dirty handlers → direct invalidate (109); disconnect still uses sync pull.
 */

import { parseLedgerPushServerMessage } from "./ledgerPushProtocol";

export type LedgerPushWsHandlers = {
  onLedgerDirty?: (ledgerIds: string[], at: number) => void;
  onPortfolioDirty?: (bookIds: string[], at: number) => void;
  onPersonalDirty?: (domains: string[], at: number) => void;
  onOpen?: () => void;
  onClose?: () => void;
};

type Controller = {
  close: () => void;
};

const MAX_RETRY_MS = 30_000;
const BASE_RETRY_MS = 1_000;
const APP_PING_MS = 45_000;

let active: {
  ws: WebSocket | null;
  closedByUser: boolean;
  retryMs: number;
  retryTimer: ReturnType<typeof setTimeout> | null;
  pingTimer: ReturnType<typeof setInterval> | null;
  handlers: LedgerPushWsHandlers;
} | null = null;

function clearTimers() {
  if (!active) return;
  if (active.retryTimer != null) {
    clearTimeout(active.retryTimer);
    active.retryTimer = null;
  }
  if (active.pingTimer != null) {
    clearInterval(active.pingTimer);
    active.pingTimer = null;
  }
}

function wsUrl(): string {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/api/ws`;
}

function scheduleReconnect() {
  if (!active || active.closedByUser) return;
  const delay = active.retryMs;
  active.retryMs = Math.min(MAX_RETRY_MS, Math.floor(active.retryMs * 1.8));
  active.retryTimer = setTimeout(() => {
    if (!active || active.closedByUser) return;
    openSocket();
  }, delay);
}

function openSocket() {
  if (!active || active.closedByUser) return;
  clearTimers();

  let ws: WebSocket;
  try {
    ws = new WebSocket(wsUrl());
  } catch {
    scheduleReconnect();
    return;
  }

  active.ws = ws;

  ws.addEventListener("open", () => {
    if (!active || active.ws !== ws) return;
    active.retryMs = BASE_RETRY_MS;
    active.handlers.onOpen?.();
    active.pingTimer = setInterval(() => {
      if (active?.ws?.readyState === WebSocket.OPEN) {
        try {
          active.ws.send(JSON.stringify({ type: "ping" }));
        } catch {
          // ignore
        }
      }
    }, APP_PING_MS);
  });

  ws.addEventListener("message", (ev) => {
    if (!active || typeof ev.data !== "string") return;
    const msg = parseLedgerPushServerMessage(ev.data);
    if (!msg) return;
    if (msg.type === "ledger_dirty") {
      active.handlers.onLedgerDirty?.(msg.ledgerIds, msg.at);
    } else if (msg.type === "portfolio_dirty") {
      active.handlers.onPortfolioDirty?.(msg.bookIds, msg.at);
    } else if (msg.type === "personal_dirty") {
      active.handlers.onPersonalDirty?.(msg.domains, msg.at);
    }
  });

  ws.addEventListener("close", () => {
    if (!active || active.ws !== ws) return;
    active.ws = null;
    clearTimers();
    active.handlers.onClose?.();
    scheduleReconnect();
  });

  ws.addEventListener("error", () => {
    // close event will follow and schedule reconnect
    try {
      ws.close();
    } catch {
      // ignore
    }
  });
}

/** Start (or replace) the singleton ledger push WS. Same-origin cookies apply. */
export function connectLedgerPushWs(
  handlers: LedgerPushWsHandlers = {},
): Controller {
  closeLedgerPushWs();
  active = {
    ws: null,
    closedByUser: false,
    retryMs: BASE_RETRY_MS,
    retryTimer: null,
    pingTimer: null,
    handlers,
  };
  openSocket();
  return {
    close: () => closeLedgerPushWs(),
  };
}

export function closeLedgerPushWs(): void {
  if (!active) return;
  active.closedByUser = true;
  clearTimers();
  const ws = active.ws;
  active.ws = null;
  active = null;
  if (
    ws &&
    (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)
  ) {
    try {
      ws.close(1000, "client close");
    } catch {
      // ignore
    }
  }
}

export function isLedgerPushWsConnected(): boolean {
  return active?.ws?.readyState === WebSocket.OPEN;
}

/** If the singleton exists but is not OPEN, open immediately (skip backoff wait). */
export function nudgeLedgerPushWsReconnect(): void {
  if (!active || active.closedByUser) return;
  if (active.ws?.readyState === WebSocket.OPEN) return;
  if (active.ws?.readyState === WebSocket.CONNECTING) return;
  clearTimers();
  active.retryMs = BASE_RETRY_MS;
  openSocket();
}

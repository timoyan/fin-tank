/**
 * Per-user WebSocket hub (Hibernation API).
 * DO id = userId. Pages `/api/ws` proxies after session check.
 */
import { DurableObject } from "cloudflare:workers";
import {
  encodeLedgerPushMessage,
  parseLedgerPushClientMessage,
  parseLedgerPushServerMessage,
} from "../lib/ledgerPushProtocol";

export type UserPresenceEnv = Record<string, never>;

const DIRTY_TYPES = new Set([
  "ledger_dirty",
  "portfolio_dirty",
  "personal_dirty",
]);

export class UserPresence extends DurableObject<UserPresenceEnv> {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // Internal notify (callers via stub.fetch). Not exposed as public Pages route.
    if (url.pathname === "/notify" && request.method === "POST") {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return new Response(JSON.stringify({ error: "Invalid JSON" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      const msg = parseLedgerPushServerMessage(JSON.stringify(body));
      if (!msg || !DIRTY_TYPES.has(msg.type)) {
        return new Response(
          JSON.stringify({
            error: "Expected ledger_dirty|portfolio_dirty|personal_dirty",
          }),
          {
            status: 400,
            headers: { "Content-Type": "application/json" },
          },
        );
      }
      const payload = encodeLedgerPushMessage(msg);
      const sockets = this.ctx.getWebSockets();
      for (const ws of sockets) {
        try {
          ws.send(payload);
        } catch {
          // drop broken socket; close path cleans up
        }
      }
      return new Response(JSON.stringify({ ok: true, fans: sockets.length }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const upgrade = request.headers.get("Upgrade");
    if (upgrade?.toLowerCase() !== "websocket") {
      return new Response("Expected Upgrade: websocket", { status: 426 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ connectedAt: Date.now() });

    try {
      server.send(encodeLedgerPushMessage({ type: "hello", at: Date.now() }));
    } catch {
      // client may not be ready; hello is best-effort
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    const clientMsg = parseLedgerPushClientMessage(message);
    if (clientMsg?.type === "ping") {
      try {
        ws.send(encodeLedgerPushMessage({ type: "pong", at: Date.now() }));
      } catch {
        // ignore
      }
    }
  }

  async webSocketClose(
    ws: WebSocket,
    code: number,
    reason: string,
    _wasClean: boolean,
  ) {
    // compat_date >= 2026-04-07 auto-replies; calling close remains safe.
    try {
      ws.close(code, reason);
    } catch {
      // already closing
    }
  }
}

const CHANNEL_NAME = "fin-tank-auth";

type AuthBroadcastMessage =
  { type: "expired"; reason?: string } | { type: "logout" };

type SessionExpiredListener = (reason?: string) => void;
type SessionLogoutListener = () => void;

const EXCLUDED_EXACT_PATHS = new Set([
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/change-password",
  "/api/auth/verify-email",
  "/api/auth/reset-password",
  "/api/auth/forgot-password",
  "/api/auth/resend-verification",
]);

const EXCLUDED_PREFIX_PATHS = [
  "/api/auth/step-up/",
  "/api/auth/passkey/login/",
];

const expiredListeners = new Set<SessionExpiredListener>();
const logoutListeners = new Set<SessionLogoutListener>();

let channel: BroadcastChannel | null = null;
let channelCtor: typeof BroadcastChannel | null = null;

function emitExpiredLocal(reason?: string): void {
  for (const listener of expiredListeners) {
    listener(reason);
  }
}

function emitLogoutLocal(): void {
  for (const listener of logoutListeners) {
    listener();
  }
}

function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") return null;
  if (channel && channelCtor === BroadcastChannel) return channel;
  if (channel) {
    try {
      channel.close();
    } catch {
      // ignore close errors
    }
    channel = null;
  }
  try {
    const next = new BroadcastChannel(CHANNEL_NAME);
    next.onmessage = (event: MessageEvent<AuthBroadcastMessage>) => {
      const data = event.data;
      if (!data || typeof data !== "object") return;
      if (data.type === "expired") {
        emitExpiredLocal(data.reason);
      } else if (data.type === "logout") {
        emitLogoutLocal();
      }
    };
    channel = next;
    channelCtor = BroadcastChannel;
    return channel;
  } catch {
    return null;
  }
}

function postMessageSafe(message: AuthBroadcastMessage): void {
  const ch = getChannel();
  if (!ch) return;
  try {
    ch.postMessage(message);
  } catch {
    // ignore closed/restricted BroadcastChannel errors
  }
}

function rawPathnameOf(requestUrl: string): string {
  try {
    return new URL(requestUrl, "http://localhost").pathname;
  } catch {
    return requestUrl.split("?")[0]?.split("#")[0] ?? requestUrl;
  }
}

/**
 * Returns false for auth endpoints where 401 means bad credentials or an
 * unauthenticated flow rather than a revoked/expired session.
 */
export function shouldTriggerSessionExpired(requestUrl: string): boolean {
  const rawPathname = rawPathnameOf(requestUrl);
  const normalized = rawPathname.replace(/\/+$/, "") || "/";
  if (EXCLUDED_EXACT_PATHS.has(normalized)) return false;
  for (const prefix of EXCLUDED_PREFIX_PATHS) {
    if (rawPathname.startsWith(prefix) || normalized === prefix.slice(0, -1)) {
      return false;
    }
  }
  return true;
}

export function notifySessionExpired(reason?: string): void {
  emitExpiredLocal(reason);
  postMessageSafe(
    reason !== undefined ? { type: "expired", reason } : { type: "expired" },
  );
}

function maybeCloseChannel(): void {
  if (expiredListeners.size > 0 || logoutListeners.size > 0) return;
  if (!channel) return;
  try {
    channel.close();
  } catch {
    // ignore close errors
  }
  channel = null;
  channelCtor = null;
}

export function onSessionExpired(listener: SessionExpiredListener): () => void {
  expiredListeners.add(listener);
  getChannel();
  return () => {
    expiredListeners.delete(listener);
    maybeCloseChannel();
  };
}

export function notifySessionLogout(): void {
  postMessageSafe({ type: "logout" });
}

export function onSessionLogout(listener: SessionLogoutListener): () => void {
  logoutListeners.add(listener);
  getChannel();
  return () => {
    logoutListeners.delete(listener);
    maybeCloseChannel();
  };
}

/** Clears in-process listeners between Vitest cases (parallel app tests share this module). */
export function resetAuthSessionListenersForTests(): void {
  expiredListeners.clear();
  logoutListeners.clear();
  maybeCloseChannel();
}

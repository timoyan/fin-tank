export const OAUTH_RETURN_KEY = "fin_tank_oauth_authorize_return";

export function stashOAuthAuthorizeReturn(): void {
  if (typeof window === "undefined") return;
  if (window.location.pathname === "/oauth/authorize") {
    sessionStorage.setItem(
      OAUTH_RETURN_KEY,
      `${window.location.pathname}${window.location.search}`,
    );
  }
}

const OAUTH_RETURN_BASE_ORIGIN = "https://placeholder.local";

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function normalizeOAuthAuthorizeReturn(v: string | null): string | null {
  if (!v?.startsWith("/oauth/authorize")) return null;
  if (v.includes("\\") || hasControlChar(v)) return null;
  try {
    const parsed = new URL(v, OAUTH_RETURN_BASE_ORIGIN);
    if (parsed.origin !== OAUTH_RETURN_BASE_ORIGIN) return null;
    if (parsed.pathname !== "/oauth/authorize") return null;
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return null;
  }
}

export function peekOAuthAuthorizeReturn(): string | null {
  if (typeof window === "undefined") return null;
  return normalizeOAuthAuthorizeReturn(
    sessionStorage.getItem(OAUTH_RETURN_KEY),
  );
}

export function consumeOAuthAuthorizeReturn(): string | null {
  if (typeof window === "undefined") return null;
  const v = sessionStorage.getItem(OAUTH_RETURN_KEY);
  if (v !== null) sessionStorage.removeItem(OAUTH_RETURN_KEY);
  return normalizeOAuthAuthorizeReturn(v);
}

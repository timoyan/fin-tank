import type { AuthenticatorTransport } from "@simplewebauthn/server";
import { newId } from "#fn/auth";

export const CHALLENGE_TTL_MS = 5 * 60 * 1000;
export const DEFAULT_PASSKEY_NAME = "此裝置 Passkey";
export const PASSKEY_NAME_MAX_LEN = 64;

export interface PasskeyEnv {
  DB: D1Database;
  WEBAUTHN_RP_ID?: string;
  WEBAUTHN_EXPECTED_ORIGINS?: string;
  WEBAUTHN_RP_NAME?: string;
}

export type WebAuthnConfig = {
  rpID: string;
  rpName: string;
  expectedOrigins: string[];
};

export type PasskeyKind = "register" | "login";

export type PasskeyRow = {
  id: string;
  user_id: string;
  credential_id: string;
  public_key: string;
  counter: number;
  transports: string;
  device_type: string;
  backed_up: number;
  name: string;
  created_at: number;
  last_used_at: number | null;
};

export type PasskeyPublicRow = {
  id: string;
  name: string;
  device_type: string;
  backed_up: boolean;
  created_at: number;
  last_used_at: number | null;
};

/**
 * Resolve RP ID and expected origins from explicit env vars.
 * Falls back to request URL ONLY when hostname is localhost (IP literals like 127.0.0.1 are invalid WebAuthn RP IDs).
 * Returns null on unconfigured non-localhost hosts (callers respond 503).
 */
export function resolveWebAuthnConfig(
  request: Request,
  env: PasskeyEnv,
): WebAuthnConfig | null {
  const rpID = (env.WEBAUTHN_RP_ID || "").trim();
  const rawOrigins = (env.WEBAUTHN_EXPECTED_ORIGINS || "").trim();
  const rpName = (env.WEBAUTHN_RP_NAME || "").trim() || "Fin Tank";

  if (rpID && rawOrigins) {
    const expectedOrigins = rawOrigins
      .split(",")
      .map((s) => s.trim().replace(/\/+$/, ""))
      .filter(Boolean);
    if (expectedOrigins.length > 0) {
      return { rpID, rpName, expectedOrigins };
    }
  }

  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    return null;
  }

  if (url.hostname === "localhost") {
    return {
      rpID: url.hostname,
      rpName,
      expectedOrigins: [url.origin],
    };
  }

  return null;
}

export function normalizePasskeyName(raw?: unknown): string {
  if (typeof raw !== "string") return DEFAULT_PASSKEY_NAME;
  const normalized = raw
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, PASSKEY_NAME_MAX_LEN)
    .trim();
  return normalized || DEFAULT_PASSKEY_NAME;
}

export async function createChallenge(
  db: D1Database,
  opts: {
    challenge: string;
    kind: PasskeyKind;
    userId?: string | null;
    now?: number;
  },
): Promise<string> {
  const now = opts.now ?? Date.now();
  const id = newId("wac");
  const expiresAt = now + CHALLENGE_TTL_MS;

  await db
    .prepare("DELETE FROM webauthn_challenges WHERE expires_at <= ?")
    .bind(now)
    .run();

  await db
    .prepare(
      `INSERT INTO webauthn_challenges (id, challenge, kind, user_id, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(id, opts.challenge, opts.kind, opts.userId ?? null, expiresAt, now)
    .run();

  return id;
}

export async function consumeChallenge(
  db: D1Database,
  opts: {
    id: string;
    kind: PasskeyKind;
    userId?: string;
    now?: number;
  },
): Promise<string | null> {
  const now = opts.now ?? Date.now();

  if (opts.kind === "register") {
    if (!opts.userId) return null;
    const row = await db
      .prepare(
        `DELETE FROM webauthn_challenges
         WHERE id = ? AND kind = 'register' AND user_id = ? AND expires_at > ?
         RETURNING challenge`,
      )
      .bind(opts.id, opts.userId, now)
      .first<{ challenge: string }>();
    return row?.challenge ?? null;
  }

  if (opts.userId) {
    const row = await db
      .prepare(
        `DELETE FROM webauthn_challenges
         WHERE id = ? AND kind = 'login' AND user_id = ? AND expires_at > ?
         RETURNING challenge`,
      )
      .bind(opts.id, opts.userId, now)
      .first<{ challenge: string }>();
    return row?.challenge ?? null;
  }

  const row = await db
    .prepare(
      `DELETE FROM webauthn_challenges
       WHERE id = ? AND kind = 'login' AND user_id IS NULL AND expires_at > ?
       RETURNING challenge`,
    )
    .bind(opts.id, now)
    .first<{ challenge: string }>();
  return row?.challenge ?? null;
}

/**
 * Safe counter check:
 * - Synced Passkeys keep counter at 0 (0 -> 0 is valid).
 * - Hardware keys increment monotonically (stored > 0 requires newCounter > stored).
 */
export function isCounterValid(
  storedCounter: number,
  newCounter: number,
): boolean {
  if (storedCounter > 0 && newCounter <= storedCounter) {
    return false;
  }
  return true;
}

export function parseTransports(
  raw: string | null | undefined,
): AuthenticatorTransport[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AuthenticatorTransport => typeof item === "string",
    );
  } catch {
    return [];
  }
}

export type PasskeyPublicSelectRow = Pick<
  PasskeyRow,
  "id" | "name" | "device_type" | "backed_up" | "created_at" | "last_used_at"
>;

export function formatPasskeyPublicRow(
  row: PasskeyPublicSelectRow,
): PasskeyPublicRow {
  return {
    id: row.id,
    name: row.name,
    device_type: row.device_type,
    backed_up: row.backed_up === 1,
    created_at: row.created_at,
    last_used_at: row.last_used_at,
  };
}

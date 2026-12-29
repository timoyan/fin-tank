/**
 * Password hashing and verification for fin-tank authn core.
 *
 * Current format: `scrypt$16384$8$1$<saltHex>$<hashHex>` (node:crypto scrypt).
 * Legacy format (verify-only, upgraded on login): `pbkdf2$<iterations>$<saltHex>$<hashHex>`.
 */

import { scrypt as nodeScrypt, timingSafeEqual } from "node:crypto";

export const SCRYPT_N = 16384;
export const SCRYPT_R = 8;
export const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 32;
const SCRYPT_SALT_BYTES = 16;

/** Valid scrypt record so a missing account/credential pays the same derive cost. */
export const DUMMY_PASSWORD_HASH =
  "scrypt$16384$8$1$00112233445566778899aabbccddeeff$00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";

export function bytesToHex(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return [...arr].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function deriveScrypt(
  password: string,
  salt: Uint8Array,
  N: number,
  r: number,
  p: number,
  keylen: number,
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    nodeScrypt(
      password,
      salt,
      keylen,
      { N, r, p, maxmem: 64 * 1024 * 1024 },
      (err, derivedKey) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(new Uint8Array(derivedKey));
      },
    );
  });
}

function constantTimeEquals(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SCRYPT_SALT_BYTES));
  const derived = await deriveScrypt(
    password,
    salt,
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    SCRYPT_KEYLEN,
  );
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${bytesToHex(salt)}$${bytesToHex(derived)}`;
}

async function verifyScrypt(
  password: string,
  parts: string[],
): Promise<boolean> {
  if (parts.length !== 6) return false;
  const N = Number.parseInt(parts[1], 10);
  const r = Number.parseInt(parts[2], 10);
  const p = Number.parseInt(parts[3], 10);
  if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p)) {
    return false;
  }
  if (N < 1024 || (N & (N - 1)) !== 0 || r < 1 || p < 1) return false;
  const salt = hexToBytes(parts[4]);
  const expected = hexToBytes(parts[5]);
  if (!salt || !expected || salt.length === 0 || expected.length === 0) {
    return false;
  }
  try {
    const actual = await deriveScrypt(password, salt, N, r, p, expected.length);
    return constantTimeEquals(actual, expected);
  } catch {
    return false;
  }
}

async function verifyPbkdf2(
  password: string,
  parts: string[],
): Promise<boolean> {
  if (parts.length !== 4) return false;
  const iterations = Number.parseInt(parts[1], 10);
  if (!Number.isFinite(iterations) || iterations < 1000) return false;
  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);
  if (!salt || !expected || salt.length === 0 || expected.length === 0) {
    return false;
  }
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: salt as Uint8Array<ArrayBuffer>,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    expected.length * 8,
  );
  const actual = new Uint8Array(bits);
  return constantTimeEquals(actual, expected);
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const parts = stored.split("$");
  if (parts[0] === "scrypt") {
    return verifyScrypt(password, parts);
  }
  if (parts[0] === "pbkdf2") {
    return verifyPbkdf2(password, parts);
  }
  return false;
}

/**
 * True when a stored password hash uses a legacy algorithm or weaker parameters
 * and should be transparently re-hashed to the current scrypt format on login.
 */
export function needsPasswordRehash(stored: string): boolean {
  const parts = stored.split("$");
  if (parts[0] !== "scrypt" || parts.length !== 6) return true;
  const N = Number.parseInt(parts[1], 10);
  const r = Number.parseInt(parts[2], 10);
  const p = Number.parseInt(parts[3], 10);
  return N !== SCRYPT_N || r !== SCRYPT_R || p !== SCRYPT_P;
}

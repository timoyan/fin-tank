import { describe, expect, it } from "vitest";
import {
  DUMMY_PASSWORD_HASH,
  hashPassword,
  needsPasswordRehash,
  SCRYPT_N,
  SCRYPT_P,
  SCRYPT_R,
  verifyPassword,
} from "./password";

async function makeLegacyPbkdf2Hash(
  password: string,
  iterations = 10000,
): Promise<string> {
  const salt = new Uint8Array(16).fill(7);
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    keyMaterial,
    256,
  );
  const toHex = (arr: Uint8Array) =>
    [...arr].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `pbkdf2$${iterations}$${toHex(salt)}$${toHex(new Uint8Array(bits))}`;
}

describe("authn/password", () => {
  it("hashes passwords with scrypt format and verifies correctly", async () => {
    const hash = await hashPassword("correct-horse-battery-staple");
    expect(hash).toMatch(
      new RegExp(
        `^scrypt\\$${SCRYPT_N}\\$${SCRYPT_R}\\$${SCRYPT_P}\\$[0-9a-f]{32}\\$[0-9a-f]{64}$`,
      ),
    );
    expect(await verifyPassword("correct-horse-battery-staple", hash)).toBe(
      true,
    );
    expect(await verifyPassword("wrong-password", hash)).toBe(false);
    expect(needsPasswordRehash(hash)).toBe(false);
  });

  it("verifies legacy pbkdf2 hashes and flags them for rehash", async () => {
    const legacy = await makeLegacyPbkdf2Hash("legacy-secret-123");
    expect(await verifyPassword("legacy-secret-123", legacy)).toBe(true);
    expect(await verifyPassword("wrong-secret", legacy)).toBe(false);
    expect(needsPasswordRehash(legacy)).toBe(true);
  });

  it("flags weaker scrypt parameters for rehash", () => {
    expect(
      needsPasswordRehash(
        "scrypt$8192$8$1$00112233445566778899aabbccddeeff$00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff",
      ),
    ).toBe(true);
    expect(needsPasswordRehash("unknown$foo$bar")).toBe(true);
  });

  it("DUMMY_PASSWORD_HASH is a valid scrypt hash that rejects arbitrary input", async () => {
    expect(needsPasswordRehash(DUMMY_PASSWORD_HASH)).toBe(false);
    expect(await verifyPassword("anything", DUMMY_PASSWORD_HASH)).toBe(false);
  });

  it("rejects malformed hashes safely", async () => {
    expect(await verifyPassword("pw", "")).toBe(false);
    expect(await verifyPassword("pw", "scrypt$bad")).toBe(false);
    expect(await verifyPassword("pw", "scrypt$16384$8$1$zz$zz")).toBe(false);
    expect(
      await verifyPassword(
        "pw",
        "scrypt$12345$8$1$00112233445566778899aabbccddeeff$00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff",
      ),
    ).toBe(false);
    expect(
      await verifyPassword(
        "pw",
        "scrypt$1048576$8$1$00112233445566778899aabbccddeeff$00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff",
      ),
    ).toBe(false);
    expect(await verifyPassword("pw", "pbkdf2$bad$aa$bb")).toBe(false);
  });
});

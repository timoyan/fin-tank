/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import { pkceChallengeS256, verifyPkceS256 } from "./pkce";

describe("oauth pkce", () => {
  it("S256 challenge is stable and verifies", async () => {
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    const challenge = await pkceChallengeS256(verifier);
    expect(challenge).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await verifyPkceS256(verifier, challenge)).toBe(true);
    expect(await verifyPkceS256("wrong-verifier", challenge)).toBe(false);
  });
});

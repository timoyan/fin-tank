import { describe, expect, it } from "vitest";
import { isStepUpFresh, STEP_UP_WINDOW_MS, stepUpExpiresAt } from "../stepUp";
import {
  isUnverifiedAccountExpired,
  UNVERIFIED_REGISTRATION_TTL_MS,
} from "../unverifiedExpiry";
import { OidcClaimValidationError, validateOidcIdTokenClaims } from "./client";
import {
  getConfiguredOidcProviders,
  isAllowlistedOidcProvider,
  resolveOidcCallbackUrl,
  resolveOidcProvider,
} from "./providers";
import { sanitizeOidcRedirect } from "./state";

const GOOGLE_ISSUER = "https://accounts.google.com";

describe("OIDC providers allowlist", () => {
  it("accepts only allowlisted providers", () => {
    expect(isAllowlistedOidcProvider("google")).toBe(true);
    expect(isAllowlistedOidcProvider("https://evil.example")).toBe(false);
    expect(isAllowlistedOidcProvider("unknown")).toBe(false);
  });

  it("reports unconfigured when secrets are absent", () => {
    const env = { DB: {} as D1Database };
    expect(getConfiguredOidcProviders(env)).toEqual([]);
    expect(resolveOidcProvider(env, "google")).toEqual({
      ok: false,
      reason: "unconfigured",
    });
    expect(resolveOidcProvider(env, "evil")).toEqual({
      ok: false,
      reason: "unknown_provider",
    });
  });

  it("returns configured google provider when client id and secret exist", () => {
    const env = {
      DB: {} as D1Database,
      OIDC_GOOGLE_CLIENT_ID: "cid",
      OIDC_GOOGLE_CLIENT_SECRET: "csec",
    };
    expect(getConfiguredOidcProviders(env)).toEqual([
      { id: "google", label: "Google" },
    ]);
    const req = new Request(
      "https://app.example.com/api/auth/oidc/google/start",
    );
    expect(resolveOidcCallbackUrl(req, env, "google")).toBe(
      "https://app.example.com/api/auth/oidc/google/callback",
    );
  });
});

describe("validateOidcIdTokenClaims", () => {
  it("accepts valid claims with strict boolean email_verified === true", () => {
    const identity = validateOidcIdTokenClaims(
      {
        iss: GOOGLE_ISSUER,
        sub: "sub-123",
        email: "  Alice@Example.COM ",
        email_verified: true,
        name: "Alice",
      },
      GOOGLE_ISSUER,
    );
    expect(identity).toEqual({
      issuer: GOOGLE_ISSUER,
      subject: "sub-123",
      email: "alice@example.com",
      emailVerified: true,
      name: "Alice",
    });
  });

  it("rejects missing, false, string, and numeric email_verified", () => {
    for (const bad of [undefined, false, "true", 1, null]) {
      expect(() =>
        validateOidcIdTokenClaims(
          {
            iss: GOOGLE_ISSUER,
            sub: "sub-123",
            email: "alice@example.com",
            email_verified: bad,
          },
          GOOGLE_ISSUER,
        ),
      ).toThrowError(OidcClaimValidationError);
    }
  });

  it("rejects mismatched issuer or missing sub", () => {
    expect(() =>
      validateOidcIdTokenClaims(
        {
          iss: "https://other.example",
          sub: "sub-123",
          email: "alice@example.com",
          email_verified: true,
        },
        GOOGLE_ISSUER,
      ),
    ).toThrowError(OidcClaimValidationError);

    expect(() =>
      validateOidcIdTokenClaims(
        {
          iss: GOOGLE_ISSUER,
          sub: "",
          email: "alice@example.com",
          email_verified: true,
        },
        GOOGLE_ISSUER,
      ),
    ).toThrowError(OidcClaimValidationError);
  });
});

describe("sanitizeOidcRedirect", () => {
  it("permits single-slash relative paths and blocks protocol-relative, backslash, control-char, or external URLs", () => {
    expect(sanitizeOidcRedirect("/settings?tab=a#sec", "/")).toBe(
      "/settings?tab=a#sec",
    );
    expect(sanitizeOidcRedirect("//evil.com", "/")).toBe("/");
    expect(sanitizeOidcRedirect("/\\evil.com", "/")).toBe("/");
    expect(sanitizeOidcRedirect("/%5Cevil.com", "/")).toBe("/");
    expect(sanitizeOidcRedirect("/\t/evil.com", "/")).toBe("/");
    expect(sanitizeOidcRedirect("\\\\evil.com", "/")).toBe("/");
    expect(sanitizeOidcRedirect("https://evil.com", "/")).toBe("/");
    expect(sanitizeOidcRedirect("", "/login")).toBe("/login");
  });
});

describe("validateOidcIdTokenClaims auth_time for step_up", () => {
  it("requires fresh numeric auth_time when requireFreshAuthSinceMs is set", () => {
    const nowMs = 1_700_000_000_000;
    const nowSec = Math.floor(nowMs / 1000);
    expect(
      validateOidcIdTokenClaims(
        {
          iss: GOOGLE_ISSUER,
          sub: "sub-1",
          email: "alice@example.com",
          email_verified: true,
          auth_time: nowSec,
        },
        GOOGLE_ISSUER,
        { requireFreshAuthSinceMs: nowMs - 60_000 },
      ).subject,
    ).toBe("sub-1");

    expect(() =>
      validateOidcIdTokenClaims(
        {
          iss: GOOGLE_ISSUER,
          sub: "sub-1",
          email: "alice@example.com",
          email_verified: true,
          auth_time: nowSec - 120,
        },
        GOOGLE_ISSUER,
        { requireFreshAuthSinceMs: nowMs - 60_000 },
      ),
    ).toThrowError(OidcClaimValidationError);

    expect(() =>
      validateOidcIdTokenClaims(
        {
          iss: GOOGLE_ISSUER,
          sub: "sub-1",
          email: "alice@example.com",
          email_verified: true,
        },
        GOOGLE_ISSUER,
        { requireFreshAuthSinceMs: nowMs - 60_000 },
      ),
    ).toThrowError(OidcClaimValidationError);
  });
});

describe("step-up recency window", () => {
  it("enforces 10-minute freshness window", () => {
    const now = 1_000_000;
    expect(STEP_UP_WINDOW_MS).toBe(10 * 60 * 1000);
    expect(isStepUpFresh(now - STEP_UP_WINDOW_MS + 1, now)).toBe(true);
    expect(isStepUpFresh(now - STEP_UP_WINDOW_MS, now)).toBe(false);
    expect(stepUpExpiresAt(now)).toBe(now + STEP_UP_WINDOW_MS);
  });
});

describe("unverified registration expiration", () => {
  it("expires unverified accounts after 1 hour and never expires verified accounts", () => {
    const now = 10_000_000;
    expect(UNVERIFIED_REGISTRATION_TTL_MS).toBe(60 * 60 * 1000);
    expect(
      isUnverifiedAccountExpired(
        { email_verified: 0, created_at: now - UNVERIFIED_REGISTRATION_TTL_MS },
        now,
      ),
    ).toBe(true);
    expect(
      isUnverifiedAccountExpired(
        {
          email_verified: 0,
          created_at: now - UNVERIFIED_REGISTRATION_TTL_MS + 1,
        },
        now,
      ),
    ).toBe(false);
    expect(
      isUnverifiedAccountExpired(
        {
          email_verified: 1,
          created_at: now - UNVERIFIED_REGISTRATION_TTL_MS * 10,
        },
        now,
      ),
    ).toBe(false);
  });
});

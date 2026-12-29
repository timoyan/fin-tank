import { describe, expect, it } from "vitest";
import { extractEmailDomain, sanitizeAuditMetadata } from "./audit";

describe("sanitizeAuditMetadata", () => {
  it("keeps allowlisted safe primitive keys and drops sensitive keys", () => {
    const out = sanitizeAuditMetadata({
      provider: "google",
      method: "password",
      reason: "invalid_credentials",
      target_session_id: "sess_123",
      passkey_name: "MacBook Touch ID",
      revoked_count: 3,
      new_email_domain: "example.com",
      password: "super-secret-password",
      password_hash: "scrypt:1234",
      token: "tok_secret",
      session_token: "sess_tok",
      nested: { secret: "nope" },
      flag: true,
      nanValue: Number.NaN,
    });

    expect(out).toEqual({
      provider: "google",
      method: "password",
      reason: "invalid_credentials",
      target_session_id: "sess_123",
      passkey_name: "MacBook Touch ID",
      revoked_count: 3,
      new_email_domain: "example.com",
    });
  });

  it("caps long string metadata values to 120 characters", () => {
    const out = sanitizeAuditMetadata({
      reason: "x".repeat(200),
    });
    expect((out.reason as string).length).toBe(120);
  });

  it("returns empty object when input is undefined", () => {
    expect(sanitizeAuditMetadata(undefined)).toEqual({});
  });
});

describe("extractEmailDomain", () => {
  it("extracts lowercased domain from email", () => {
    expect(extractEmailDomain("User@Example.COM")).toBe("example.com");
    expect(extractEmailDomain("not-an-email")).toBe("");
  });
});

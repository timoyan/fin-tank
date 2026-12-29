/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import {
  authLoginEmptyEmail,
  authLoginMissingPassword,
  authLoginValid,
  authLoginWrongTypes,
  authRegisterMinimal,
  authRegisterMissingEmail,
  authRegisterValid,
} from "../../../src/shared/validation/fixtures/auth";
import { AuthLoginBodySchema, AuthRegisterBodySchema } from "./auth";
import { safeParseSchema } from "./parse";

describe("AuthLoginBodySchema", () => {
  it("accepts valid login body", () => {
    const r = safeParseSchema(AuthLoginBodySchema, authLoginValid);
    expect(r.ok).toBe(true);
  });

  it("rejects missing password", () => {
    const r = safeParseSchema(
      AuthLoginBodySchema,
      authLoginMissingPassword,
      "Invalid body",
    );
    expect(r).toEqual({ ok: false, message: "Invalid body" });
  });

  it("rejects empty email", () => {
    expect(safeParseSchema(AuthLoginBodySchema, authLoginEmptyEmail).ok).toBe(
      false,
    );
  });

  it("rejects wrong types", () => {
    expect(safeParseSchema(AuthLoginBodySchema, authLoginWrongTypes).ok).toBe(
      false,
    );
  });
});

describe("AuthRegisterBodySchema", () => {
  it("accepts full and minimal register bodies", () => {
    expect(safeParseSchema(AuthRegisterBodySchema, authRegisterValid).ok).toBe(
      true,
    );
    expect(
      safeParseSchema(AuthRegisterBodySchema, authRegisterMinimal).ok,
    ).toBe(true);
  });

  it("rejects missing email", () => {
    expect(
      safeParseSchema(AuthRegisterBodySchema, authRegisterMissingEmail).ok,
    ).toBe(false);
  });
});

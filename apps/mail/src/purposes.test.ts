import { describe, expect, it } from "vitest";
import { fromAddressForPurpose, isMailPurpose } from "./purposes";

describe("purposes", () => {
  it("recognizes known purposes", () => {
    expect(isMailPurpose("password_reset")).toBe(true);
    expect(isMailPurpose("registration")).toBe(true);
    expect(isMailPurpose("marketing")).toBe(false);
  });

  it("maps password_reset From", () => {
    expect(
      fromAddressForPurpose("password_reset", {
        FROM_PASSWORD_RESET: "a@example.com",
      }),
    ).toBe("a@example.com");
  });

  it("returns null when unset", () => {
    expect(fromAddressForPurpose("registration", {})).toBeNull();
  });
});

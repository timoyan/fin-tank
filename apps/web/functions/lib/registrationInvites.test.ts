import { describe, expect, it } from "vitest";
import { isBootstrapOpen, parseRegisterMode } from "./registrationInvites";

describe("registrationInvites helpers", () => {
  it("parseRegisterMode", () => {
    expect(parseRegisterMode(undefined)).toBe("open");
    expect(parseRegisterMode("invite")).toBe("invite");
    expect(parseRegisterMode("CLOSED")).toBe("closed");
    expect(parseRegisterMode("weird")).toBe("open");
  });

  it("isBootstrapOpen only when invite + empty users + not disabled", () => {
    expect(isBootstrapOpen("invite", undefined, 0)).toBe(true);
    expect(isBootstrapOpen("invite", "false", 0)).toBe(false);
    expect(isBootstrapOpen("invite", undefined, 1)).toBe(false);
    expect(isBootstrapOpen("open", undefined, 0)).toBe(false);
    expect(isBootstrapOpen("closed", undefined, 0)).toBe(false);
  });
});

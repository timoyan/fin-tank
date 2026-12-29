import { describe, expect, it } from "vitest";
import type { AppContextProps } from "@/shared/model/appContext";

const PUBLIC_FIELDS = [
  "user",
  "logout",
  "triggerSync",
  "syncStatus",
  "isMobile",
  "isOnline",
] as const satisfies readonly (keyof AppContextProps)[];

describe("AppContext public fields", () => {
  it("keeps user, logout, triggerSync, syncStatus, isMobile, isOnline", () => {
    expect(PUBLIC_FIELDS).toEqual([
      "user",
      "logout",
      "triggerSync",
      "syncStatus",
      "isMobile",
      "isOnline",
    ]);
  });
});

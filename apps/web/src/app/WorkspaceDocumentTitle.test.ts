import { describe, expect, it } from "vitest";
import { workspaceDocumentTitle } from "@/app/WorkspaceDocumentTitle";
import { setLocale } from "@/shared/i18n";

describe("workspaceDocumentTitle", () => {
  it("returns localized titles in zh-TW and en", async () => {
    await setLocale("zh-TW");
    expect(workspaceDocumentTitle("/dashboard", "")).toBe("總覽 - Fin Tank");
    expect(workspaceDocumentTitle("/more", "?tab=rates")).toBe(
      "匯率表 - Fin Tank",
    );
    expect(workspaceDocumentTitle("/unknown", "")).toBeNull();

    await setLocale("en");
    expect(workspaceDocumentTitle("/dashboard", "")).toBe(
      "Dashboard - Fin Tank",
    );
    expect(workspaceDocumentTitle("/personal", "")).toBe("Personal - Fin Tank");
    expect(workspaceDocumentTitle("/more", "?tab=rates")).toBe(
      "Exchange rates - Fin Tank",
    );
    expect(workspaceDocumentTitle("/more", "")).toBe("More - Fin Tank");
  });
});

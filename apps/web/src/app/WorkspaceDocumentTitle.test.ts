import { describe, expect, it } from "vitest";
import { workspaceDocumentTitle } from "./WorkspaceDocumentTitle";

describe("workspaceDocumentTitle", () => {
  it("names each signed-in desk", () => {
    expect(workspaceDocumentTitle("/dashboard", "")).toBe("總覽 - Fin Tank");
    expect(workspaceDocumentTitle("/personal", "")).toBe("個人 - Fin Tank");
    expect(workspaceDocumentTitle("/share", "")).toBe("共享 - Fin Tank");
    expect(workspaceDocumentTitle("/schedule", "")).toBe("排程 - Fin Tank");
    expect(workspaceDocumentTitle("/settings", "?settingsTab=data")).toBe(
      "設定 - Fin Tank",
    );
  });

  it("names the mobile 更多 tabs that are their own desks", () => {
    expect(workspaceDocumentTitle("/more", "")).toBe("更多 - Fin Tank");
    expect(workspaceDocumentTitle("/more", "?tab=schedule")).toBe(
      "排程 - Fin Tank",
    );
    expect(workspaceDocumentTitle("/more", "?tab=settings")).toBe(
      "設定 - Fin Tank",
    );
    expect(workspaceDocumentTitle("/more", "?tab=rates")).toBe(
      "匯率表 - Fin Tank",
    );
  });

  it("leaves login and other routes to their own titles", () => {
    expect(workspaceDocumentTitle("/login", "")).toBeNull();
    expect(workspaceDocumentTitle("/oauth/authorize", "")).toBeNull();
  });
});

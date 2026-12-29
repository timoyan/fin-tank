import { describe, expect, it } from "vitest";
import { setLocale } from "@/shared/i18n";
import {
  formatSyncStatusLabel,
  formatSyncStatusTitle,
} from "@/shared/sync/syncStatusLabel";

describe("formatSyncStatusLabel", () => {
  it("shows 即時 when WS is live and online", () => {
    expect(
      formatSyncStatusLabel({
        offline: false,
        wsLive: true,
        lastSyncLabel: "09/27 12:00",
      }),
    ).toBe("即時");
  });

  it("shows last sync clock when WS is down", () => {
    expect(
      formatSyncStatusLabel({
        offline: false,
        wsLive: false,
        lastSyncLabel: "09/27 12:00",
      }),
    ).toBe("已同步 · 09/27 12:00");
  });

  it("prefers offline over wsLive", () => {
    expect(
      formatSyncStatusLabel({
        offline: true,
        wsLive: true,
        lastSyncLabel: "09/27 12:00",
      }),
    ).toBe("離線 · 09/27 12:00");
  });
});

describe("formatSyncStatusTitle", () => {
  it("mentions push reads when live", () => {
    expect(
      formatSyncStatusTitle({
        syncing: false,
        offline: false,
        wsLive: true,
        lastSyncTime: 0,
      }),
    ).toMatch(/即時連線/);
  });

  it("renders English sync labels and titles when locale is en", async () => {
    await setLocale("en");
    expect(
      formatSyncStatusLabel({
        offline: false,
        wsLive: true,
        lastSyncLabel: "",
      }),
    ).toBe("Live");
    expect(
      formatSyncStatusLabel({
        offline: true,
        wsLive: false,
        lastSyncLabel: "12/29 19:00",
      }),
    ).toBe("Offline · 12/29 19:00");
    expect(
      formatSyncStatusTitle({
        syncing: true,
        offline: false,
        wsLive: false,
        lastSyncTime: 0,
      }),
    ).toBe("Syncing…");
  });
});

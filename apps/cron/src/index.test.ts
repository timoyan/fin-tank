import { describe, expect, it, vi } from "vitest";
import { isTaipeiFirstDay, runMonthlyNetWorthCron } from "./index";

describe("@fin-tank/cron scheduled net worth worker", () => {
  it("identifies Taipei 1st day across UTC boundary", () => {
    // 2026-12-31T15:59:59Z === 2026-12-31 23:59:59 Asia/Taipei
    expect(isTaipeiFirstDay(Date.parse("2026-12-31T15:59:59Z"))).toBe(false);
    // 2026-12-31T16:05:00Z === 2027-01-01 00:05:00 Asia/Taipei
    expect(isTaipeiFirstDay(Date.parse("2026-12-31T16:05:00Z"))).toBe(true);
  });

  it("skips without calling fetch when not Taipei 1st", async () => {
    const fetchMock = vi.fn();
    const res = await runMonthlyNetWorthCron(
      { PAGES_ORIGIN: "https://fin-tank.example.com", CRON_SECRET: "sec" },
      Date.parse("2026-12-31T15:59:59Z"),
      fetchMock as unknown as typeof fetch,
    );
    expect(res).toEqual({ skipped: true, reason: "not_first_of_taipei_month" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts with Bearer CRON_SECRET on Taipei 1st", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
    const res = await runMonthlyNetWorthCron(
      {
        PAGES_ORIGIN: "https://fin-tank.example.com/",
        CRON_SECRET: "super-secret",
      },
      Date.parse("2026-12-31T16:05:00Z"),
      fetchMock as unknown as typeof fetch,
    );
    expect(res).toEqual({ skipped: false, status: 200 });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://fin-tank.example.com/api/internal/cron/net-worth-snapshot",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer super-secret",
          "Content-Type": "application/json",
        },
        body: "{}",
      },
    );
  });

  it("throws when CRON_SECRET or PAGES_ORIGIN is missing", async () => {
    const fetchMock = vi.fn();
    await expect(
      runMonthlyNetWorthCron(
        { PAGES_ORIGIN: "https://fin-tank.example.com" },
        Date.parse("2026-12-31T16:05:00Z"),
        fetchMock as unknown as typeof fetch,
      ),
    ).rejects.toThrow("CRON_SECRET is required");

    await expect(
      runMonthlyNetWorthCron(
        { CRON_SECRET: "sec" },
        Date.parse("2026-12-31T16:05:00Z"),
        fetchMock as unknown as typeof fetch,
      ),
    ).rejects.toThrow("PAGES_ORIGIN is required");
  });

  it("throws descriptive error on non-2xx HTTP response", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response("Unauthorized", { status: 401 }));
    await expect(
      runMonthlyNetWorthCron(
        { PAGES_ORIGIN: "https://fin-tank.example.com", CRON_SECRET: "bad" },
        Date.parse("2026-12-31T16:05:00Z"),
        fetchMock as unknown as typeof fetch,
      ),
    ).rejects.toThrow("HTTP 401: Unauthorized");
  });
});

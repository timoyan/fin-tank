import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/shared/api/apiClient";
import { onSessionExpired } from "@/shared/auth/sessionEvents";

describe("apiClient afterResponse 401 hook", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("triggers onSessionExpired on 401 for normal authenticated API", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
    );
    globalThis.fetch = fetchMock;

    const listener = vi.fn();
    const unsub = onSessionExpired(listener);
    try {
      await expect(
        api.get("sync", { prefix: "http://localhost/api", retry: 0 }),
      ).rejects.toThrow();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledTimes(1);
    } finally {
      unsub();
    }
  });

  it("does NOT trigger onSessionExpired on 401 for /api/auth/login", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "invalid email or password" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
    );
    globalThis.fetch = fetchMock;

    const listener = vi.fn();
    const unsub = onSessionExpired(listener);
    try {
      await expect(
        api.post("auth/login", {
          prefix: "http://localhost/api",
          retry: 0,
          json: { email: "a@b.com", password: "bad" },
        }),
      ).rejects.toThrow();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(listener).not.toHaveBeenCalled();
    } finally {
      unsub();
    }
  });

  it("does NOT trigger onSessionExpired on 500 for /api/sync", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "server error" }), {
        status: 500,
        headers: { "content-type": "application/json" },
      }),
    );
    globalThis.fetch = fetchMock;

    const listener = vi.fn();
    const unsub = onSessionExpired(listener);
    try {
      await expect(
        api.get("sync", { prefix: "http://localhost/api", retry: 0 }),
      ).rejects.toThrow();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(listener).not.toHaveBeenCalled();
    } finally {
      unsub();
    }
  });
});

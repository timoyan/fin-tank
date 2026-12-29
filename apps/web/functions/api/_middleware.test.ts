import { describe, expect, it, vi } from "vitest";
import { onRequest } from "./_middleware";

function makeContext(request: Request, env: Record<string, unknown> = {}) {
  const next = vi.fn(async () => new Response("ok", { status: 200 }));
  return {
    request,
    env,
    next,
    functionPath: "/api/_middleware",
    params: {},
    data: {},
    waitUntil: () => {},
    passThroughOnException: () => {},
  } as unknown as Parameters<typeof onRequest>[0];
}

describe("API _middleware CSRF enforcement", () => {
  it("blocks cross-origin POST with session cookie before calling next()", async () => {
    const ctx = makeContext(
      new Request("https://app.example.com/api/auth/logout", {
        method: "POST",
        headers: {
          Cookie: "fin_tank_session=abc",
          Origin: "https://evil.example",
        },
      }),
    );

    const res = await onRequest(ctx);
    expect(res.status).toBe(403);
    expect(ctx.next).not.toHaveBeenCalled();
  });

  it("passes same-origin POST with session cookie to next()", async () => {
    const ctx = makeContext(
      new Request("https://app.example.com/api/auth/logout", {
        method: "POST",
        headers: {
          Cookie: "fin_tank_session=abc",
          Origin: "https://app.example.com",
        },
      }),
    );

    const res = await onRequest(ctx);
    expect(res.status).toBe(200);
    expect(ctx.next).toHaveBeenCalledTimes(1);
  });

  it("passes Bearer-only MCP POST to next()", async () => {
    const ctx = makeContext(
      new Request("https://app.example.com/api/mcp", {
        method: "POST",
        headers: {
          Authorization: "Bearer token",
        },
      }),
    );

    const res = await onRequest(ctx);
    expect(res.status).toBe(200);
    expect(ctx.next).toHaveBeenCalledTimes(1);
  });
});

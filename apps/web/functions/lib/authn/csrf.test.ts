import { describe, expect, it } from "vitest";
import { verifyCsrfOrigin } from "./csrf";

describe("verifyCsrfOrigin", () => {
  const cookie = "fin_tank_session=abc123";

  it("allows safe read-only methods even with cross-origin headers", () => {
    for (const method of ["GET", "HEAD", "OPTIONS"]) {
      const req = new Request("https://app.example.com/api/auth/me", {
        method,
        headers: {
          Cookie: cookie,
          Origin: "https://evil.example",
        },
      });
      expect(verifyCsrfOrigin(req)).toBeNull();
    }
  });

  it("allows state-changing requests without fin_tank_session cookie", () => {
    const bearerReq = new Request("https://app.example.com/api/mcp", {
      method: "POST",
      headers: {
        Authorization: "Bearer oauth_access_tok",
        Origin: "https://agent.example",
      },
    });
    expect(verifyCsrfOrigin(bearerReq)).toBeNull();

    const anonReq = new Request("https://app.example.com/api/auth/login", {
      method: "POST",
      headers: { Origin: "https://app.example.com" },
    });
    expect(verifyCsrfOrigin(anonReq)).toBeNull();
  });

  it("allows same-origin Origin header and same-origin Referer fallback", () => {
    const originReq = new Request("https://app.example.com/api/sync", {
      method: "POST",
      headers: {
        Cookie: cookie,
        Origin: "https://app.example.com",
      },
    });
    expect(verifyCsrfOrigin(originReq)).toBeNull();

    const refererReq = new Request("https://app.example.com/api/sync", {
      method: "DELETE",
      headers: {
        Cookie: cookie,
        Referer: "https://app.example.com/settings?tab=security",
      },
    });
    expect(verifyCsrfOrigin(refererReq)).toBeNull();
  });

  it("rejects cross-origin, Origin: null, and missing Origin+Referer on cookie mutations", async () => {
    const cases = [
      new Request("https://app.example.com/api/sync", {
        method: "POST",
        headers: { Cookie: cookie, Origin: "https://evil.example" },
      }),
      new Request("https://app.example.com/api/sync", {
        method: "PUT",
        headers: { Cookie: cookie, Origin: "null" },
      }),
      new Request("https://app.example.com/api/sync", {
        method: "PATCH",
        headers: { Cookie: cookie },
      }),
      new Request("https://app.example.com/api/sync", {
        method: "DELETE",
        headers: { Cookie: cookie, Referer: "https://evil.example/page" },
      }),
    ];

    for (const req of cases) {
      const res = verifyCsrfOrigin(req);
      expect(res).toBeInstanceOf(Response);
      expect(res?.status).toBe(403);
      const body = (await res?.json()) as { code?: string };
      expect(body.code).toBe("csrf_origin_mismatch");
    }
  });

  it("accepts configured PUBLIC_APP_ORIGIN and X-Forwarded-Proto/Host", () => {
    const configuredReq = new Request("http://internal/api/sync", {
      method: "POST",
      headers: {
        Cookie: cookie,
        Origin: "https://fin-tank.example",
      },
    });
    expect(
      verifyCsrfOrigin(configuredReq, {
        PUBLIC_APP_ORIGIN: "https://fin-tank.example/",
      }),
    ).toBeNull();

    const proxiedReq = new Request("http://127.0.0.1:8788/api/sync", {
      method: "POST",
      headers: {
        Cookie: cookie,
        Origin: "https://fin-tank.pages.dev",
        "X-Forwarded-Proto": "https",
        Host: "fin-tank.pages.dev",
      },
    });
    expect(verifyCsrfOrigin(proxiedReq)).toBeNull();

    const spoofedForwardedHostReq = new Request(
      "https://app.example.com/api/sync",
      {
        method: "POST",
        headers: {
          Cookie: cookie,
          Origin: "https://evil.example",
          "X-Forwarded-Proto": "https",
          "X-Forwarded-Host": "evil.example",
          Host: "app.example.com",
        },
      },
    );
    const blocked = verifyCsrfOrigin(spoofedForwardedHostReq);
    expect(blocked).toBeInstanceOf(Response);
    expect(blocked?.status).toBe(403);
  });
});

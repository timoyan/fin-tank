import { describe, expect, it, vi } from "vitest";
import { requireBearer } from "./auth";
import { handleSend, type MailEnv } from "./send";

function req(body: unknown, secret?: string, method = "POST"): Request {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (secret != null) headers.Authorization = `Bearer ${secret}`;
  return new Request("https://mail.test/send", {
    method,
    headers,
    body: method === "POST" ? JSON.stringify(body) : undefined,
  });
}

describe("requireBearer", () => {
  it("rejects missing secret config", () => {
    expect(requireBearer(req({}, "x"), undefined)).toBe(false);
  });

  it("accepts matching bearer", () => {
    expect(requireBearer(req({}, "sekrit"), "sekrit")).toBe(true);
  });
});

describe("handleSend", () => {
  const send = vi.fn(async () => ({ messageId: "mid_1" }));

  function env(partial: Partial<MailEnv> = {}): MailEnv {
    return {
      EMAIL: { send },
      MAIL_SEND_SECRET: "sekrit",
      FROM_PASSWORD_RESET: "reset@example.com",
      ...partial,
    };
  }

  it("401 without auth", async () => {
    const res = await handleSend(
      req({
        purpose: "password_reset",
        to: "a@b.com",
        subject: "s",
        text: "t",
      }),
      env(),
    );
    expect(res.status).toBe(401);
  });

  it("400 unknown purpose", async () => {
    const res = await handleSend(
      req(
        { purpose: "marketing", to: "a@b.com", subject: "s", text: "t" },
        "sekrit",
      ),
      env(),
    );
    expect(res.status).toBe(400);
  });

  it("400 when From missing", async () => {
    const res = await handleSend(
      req(
        {
          purpose: "registration",
          to: "a@b.com",
          subject: "s",
          text: "t",
        },
        "sekrit",
      ),
      env({ FROM_REGISTRATION: undefined }),
    );
    expect(res.status).toBe(400);
  });

  it("200 sends with purpose From", async () => {
    send.mockClear();
    const res = await handleSend(
      req(
        {
          purpose: "password_reset",
          to: "user@example.com",
          subject: "Reset",
          text: "link",
          html: "<p>link</p>",
        },
        "sekrit",
      ),
      env(),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; messageId: string };
    expect(body.ok).toBe(true);
    expect(body.messageId).toBe("mid_1");
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "user@example.com",
        from: "reset@example.com",
        subject: "Reset",
      }),
    );
  });
});

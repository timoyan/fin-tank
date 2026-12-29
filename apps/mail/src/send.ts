import { requireBearer } from "./auth";
import {
  fromAddressForPurpose,
  isMailPurpose,
  type MailPurpose,
} from "./purposes";

export type SendEmailBinding = {
  send: (message: {
    to: string;
    from: string;
    subject: string;
    text: string;
    html?: string;
  }) => Promise<{ messageId: string }>;
};

export type MailEnv = {
  EMAIL: SendEmailBinding;
  MAIL_SEND_SECRET?: string;
  FROM_PASSWORD_RESET?: string;
  FROM_REGISTRATION?: string;
};

export type SendBody = {
  purpose?: string;
  to?: string;
  subject?: string;
  text?: string;
  html?: string;
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

export async function handleSend(
  request: Request,
  env: MailEnv,
): Promise<Response> {
  if (request.method !== "POST") {
    return json(405, { error: "Method not allowed" });
  }
  if (!requireBearer(request, env.MAIL_SEND_SECRET)) {
    return json(401, { error: "Unauthorized" });
  }

  let raw: SendBody;
  try {
    raw = (await request.json()) as SendBody;
  } catch {
    return json(400, { error: "Invalid JSON" });
  }

  const purposeRaw = (raw.purpose || "").trim();
  if (!isMailPurpose(purposeRaw)) {
    return json(400, { error: "Unknown or missing purpose" });
  }
  const purpose: MailPurpose = purposeRaw;
  const to = (raw.to || "").trim();
  const subject = (raw.subject || "").trim();
  const text = (raw.text || "").trim();
  const html = raw.html != null ? String(raw.html) : undefined;
  if (!to.includes("@") || !subject || !text) {
    return json(400, { error: "Invalid to, subject, or text" });
  }

  const from = fromAddressForPurpose(purpose, {
    FROM_PASSWORD_RESET: env.FROM_PASSWORD_RESET,
    FROM_REGISTRATION: env.FROM_REGISTRATION,
  });
  if (!from) {
    return json(400, { error: `From not configured for purpose ${purpose}` });
  }

  if (!env.EMAIL?.send) {
    return json(502, { error: "Email binding unavailable" });
  }

  try {
    const result = await env.EMAIL.send({
      to,
      from,
      subject,
      text,
      ...(html ? { html } : {}),
    });
    return json(200, { ok: true, messageId: result.messageId });
  } catch (err) {
    console.error("mail send failed", err);
    return json(502, { error: "Email provider failure" });
  }
}

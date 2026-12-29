import { jsonError, jsonOk } from "#fn/auth";
import { revokeToken } from "#fn/oauth/store";

interface Env {
  DB: D1Database;
}

async function readForm(request: Request): Promise<Record<string, string>> {
  const ct = request.headers.get("Content-Type") || "";
  if (ct.includes("application/json")) {
    const body = (await request.json()) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(body)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  }
  const text = await request.text();
  const params = new URLSearchParams(text);
  const out: Record<string, string> = {};
  for (const [k, v] of params.entries()) out[k] = v;
  return out;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const form = await readForm(request);
  const token = form.token;
  const clientId = form.client_id;
  if (!token || !clientId) return jsonError("invalid_request", 400);
  await revokeToken(env.DB, token, clientId);
  return jsonOk({ revoked: true });
};

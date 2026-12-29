import { jsonError } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { patchOwnedDraft } from "#fn/chatWrites";

interface Env {
  DB: D1Database;
}

function draftId(params: Record<string, string | undefined>): string {
  return typeof params.id === "string" ? params.id.trim() : "";
}

/** PATCH /api/chat/drafts/:id — 改正本人 pending 草稿 */
export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "personal.tx.write",
  );
  if (principal instanceof Response) return principal;
  const id = draftId(context.params as Record<string, string | undefined>);
  if (!id) return jsonError("找不到草稿", 404, "chat_draft_not_found");
  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return jsonError("請傳送 JSON", 400, "invalid_json");
  }
  const fields =
    body &&
    typeof body === "object" &&
    !Array.isArray(body) &&
    (body as { fields?: unknown }).fields &&
    typeof (body as { fields?: unknown }).fields === "object" &&
    !Array.isArray((body as { fields: unknown }).fields)
      ? (body as { fields: Record<string, unknown> }).fields
      : null;
  if (!fields)
    return jsonError("fields 必填", 400, "chat_draft_fields_required");
  return patchOwnedDraft(context.env.DB, principal.userId, id, fields);
};

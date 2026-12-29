import { jsonError } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { cancelOwnedDraft } from "#fn/chatWrites";

interface Env {
  DB: D1Database;
}

/** POST /api/chat/drafts/:id/cancel */
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "personal.tx.write",
  );
  if (principal instanceof Response) return principal;
  const id =
    typeof context.params.id === "string" ? context.params.id.trim() : "";
  if (!id) return jsonError("找不到草稿", 404, "chat_draft_not_found");
  return cancelOwnedDraft(context.env.DB, principal.userId, id);
};

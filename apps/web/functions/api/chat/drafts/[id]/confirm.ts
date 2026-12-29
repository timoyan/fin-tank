import { jsonError } from "#fn/auth";
import { authenticate } from "#fn/authn";
import { confirmOwnedDraft } from "#fn/chatWrites";

interface Env {
  DB: D1Database;
  USER_PRESENCE?: unknown;
}

/** POST /api/chat/drafts/:id/confirm — 確認後才寫入財務表 */
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const principalOrRes = await authenticate(context.request, context.env);
  if (principalOrRes instanceof Response) return principalOrRes;
  const id =
    typeof context.params.id === "string" ? context.params.id.trim() : "";
  if (!id) return jsonError("找不到草稿", 404, "chat_draft_not_found");
  return confirmOwnedDraft(
    context.env,
    principalOrRes.userId,
    id,
    Date.now(),
    principalOrRes,
  );
};

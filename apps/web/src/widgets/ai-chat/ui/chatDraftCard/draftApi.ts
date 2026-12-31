import { resolveApiErrorMessage } from "@/shared/api/apiErrorCode";
import { notifySessionExpired } from "@/shared/auth/sessionEvents";
import { getActiveLocale, i18n } from "@/shared/i18n";
import type { ChatDraftCardModel } from "../chatHelpers";
import { isExpiredOrCancelledResponse, readJsonBody } from "./helpers";

interface DraftApiErrorBody {
  error?: string;
  code?: string;
}

interface PatchDraftBody extends DraftApiErrorBody {
  draft?: ChatDraftCardModel;
}

interface ConfirmDraftBody extends DraftApiErrorBody {
  result?: { view_path?: string };
}

export async function patchChatDraft(
  draftId: string,
  fields: Record<string, unknown>,
): Promise<{ res: Response; body: PatchDraftBody | null }> {
  const res = await fetch(`/api/chat/drafts/${encodeURIComponent(draftId)}`, {
    method: "PATCH",
    credentials: "include",
    headers: {
      "content-type": "application/json",
      "Accept-Language": getActiveLocale(),
    },
    body: JSON.stringify({ fields }),
  });
  return { res, body: await readJsonBody<PatchDraftBody>(res) };
}

export async function confirmChatDraft(
  draftId: string,
): Promise<{ res: Response; body: ConfirmDraftBody | null }> {
  const res = await fetch(
    `/api/chat/drafts/${encodeURIComponent(draftId)}/confirm`,
    {
      method: "POST",
      credentials: "include",
      headers: { "Accept-Language": getActiveLocale() },
    },
  );
  return { res, body: await readJsonBody<ConfirmDraftBody>(res) };
}

export async function cancelChatDraft(
  draftId: string,
): Promise<{ res: Response; body: DraftApiErrorBody | null }> {
  const res = await fetch(
    `/api/chat/drafts/${encodeURIComponent(draftId)}/cancel`,
    {
      method: "POST",
      credentials: "include",
      headers: { "Accept-Language": getActiveLocale() },
    },
  );
  if (res.ok) return { res, body: null };
  return { res, body: await readJsonBody<DraftApiErrorBody>(res) };
}

export function resolveSettleFailure(
  res: Response,
  body: DraftApiErrorBody | null,
  fallbackKey: "chat:draft.confirmError" | "chat:draft.cancelError",
): { expiredOrCancelled: boolean; message: string } {
  if (res.status === 401) {
    notifySessionExpired();
  }
  const message = resolveApiErrorMessage(body, i18n.t(fallbackKey));
  return {
    expiredOrCancelled: isExpiredOrCancelledResponse(res.status, body),
    message,
  };
}

import { jsonError } from "./auth";
import type { UserSessionPrincipal } from "./authz";
import {
  buildChatUserContent,
  chatLooksLikeImageFollowupConfirm,
  parseChatImage,
  stripImageDataUrlsForFollowup,
} from "./chatImage";
import {
  type resolveChatModelRouting,
  runChatModelWithFallback,
} from "./chatModel";
import {
  type ChatReadWidget,
  chatPrior,
  chatSystemPrompt,
  chatToolArgs,
  chatUserText,
  priorEndedWithImageSummary,
  runChatReadWithWidget,
} from "./chatReads";
import { mergeChatReadWidgets } from "./chatReads/widgets";
import {
  type ChatDraftView,
  chatLooksLikeQuery,
  chatLooksLikeWrite,
  DRAFT_CAP_REFUSAL,
  MASTER_DATA_REFUSAL,
  NO_PAYABLE_TANK_REFUSAL,
  proposeFinanceEvent,
} from "./chatWrites";
import type { SupportedLocale } from "./locale";

type ChatToolCall = {
  id?: string;
  type?: string;
  function?: { name?: string; arguments?: unknown };
};

type NormalizedChatCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

type ChatModelRouting = ReturnType<typeof resolveChatModelRouting>;

type ChatToolMessage = {
  role: "tool";
  tool_call_id: string;
  content: string;
};

export type ChatModelMessage = {
  choices?: {
    message?: { content?: string | null; tool_calls?: ChatToolCall[] };
  }[];
};

type ParsedChatRequest = {
  text: string;
  parsedImage: Extract<ReturnType<typeof parseChatImage>, { ok: true }>;
  priorMessages: Record<string, unknown>[];
  messages: Record<string, unknown>[];
  queryOnly: boolean;
  writeLike: boolean;
};

const SSE_HEADERS = { "content-type": "text/event-stream" };

type LocalizedNoteKey =
  | "queryOnly"
  | "draftExists"
  | "draftPending"
  | "retryWrite"
  | "postTurnDraft"
  | "postTurnNoDraft";

const LOCALIZED_NOTES: Record<
  LocalizedNoteKey,
  Record<SupportedLocale, string>
> = {
  queryOnly: {
    en: "This is a read-only query; do not record or propose an entry.",
    "zh-TW": "這是查詢，不要入帳。",
    ja: "これは読み取り専用の質問です。記帳や下書きの提案はしないでください。",
    ko: "이것은 읽기 전용 질문입니다. 기록하거나 초안을 제안하지 마세요.",
  },
  draftExists: {
    en: "A pending draft already exists for this turn. Please handle that draft first.",
    "zh-TW": "本回合已有一筆待確認草稿，請先處理那一筆。",
    ja: "このターンには既に確認待ちの下書きがあります。先にその下書きを処理してください。",
    ko: "이번 턴에 이미 확인 대기 중인 초안이 있습니다. 먼저 해당 초안을 처리해 주세요.",
  },
  draftPending: {
    en: "Not posted yet; ask the user to confirm the draft card.",
    "zh-TW": "尚未入帳，請使用者確認草稿",
    ja: "まだ記帳されていません。ユーザーに下書きカードの確認をお願いしてください。",
    ko: "아직 기록되지 않았습니다. 사용자에게 초안 카드 확인을 요청하세요.",
  },
  retryWrite: {
    en: "The user wants to record a financial entry. Please call propose_finance_event.",
    "zh-TW": "使用者要記帳，請呼叫 propose_finance_event",
    ja: "ユーザーは記帳を希望しています。propose_finance_event を呼び出してください。",
    ko: "사용자가 기록을 원합니다. propose_finance_event를 호출하세요.",
  },
  postTurnDraft: {
    en: 'A pending draft was created in this turn. Summarize the draft fields and ask the user to confirm or edit it on the draft card. Never claim it is already posted, and never ask the user to reply "confirm" to post.',
    "zh-TW":
      "本回合已產生待確認草稿。只說明草稿欄位並請使用者在草稿卡確認或改正，不得聲稱已入帳，也不要叫使用者回覆「確認」來入帳。",
    ja: "このターンで確認待ちの下書きが作成されました。下書きの内容を説明し、下書きカードでの確認・修正のみを案内してください。既に記帳済みと言ったり、「確認」と返信するよう促してはいけません。",
    ko: '이번 턴에 확인 대기 초안이 생성되었습니다. 초안 항목을 설명하고 초안 카드에서 확인 또는 수정하라고 안내하세요. 이미 기록되었다고 말하거나 "확인"이라고 답장하라고 요청하지 마세요.',
  },
  postTurnNoDraft: {
    en: 'No pending draft was created in this turn. Do not claim a draft exists, and do not ask the user to reply "confirm" to post.',
    "zh-TW":
      "本回合沒有待確認草稿。不要聲稱已產生草稿，也不要叫使用者回覆「確認」來入帳。",
    ja: "このターンでは確認待ちの下書きは作成されていません。下書きがあると言ったり、「確認」と返信するよう促してはいけません。",
    ko: '이번 턴에는 확인 대기 초안이 생성되지 않았습니다. 초안이 있다고 말하거나 "확인"이라고 답장하라고 요청하지 마세요.',
  },
};

function localizedChatNote(
  locale: SupportedLocale,
  key: LocalizedNoteKey,
): string {
  return LOCALIZED_NOTES[key][locale] ?? LOCALIZED_NOTES[key].en;
}

function normalizeChatToolCalls(
  raw: ChatToolCall[] | undefined,
): NormalizedChatCall[] {
  return (raw ?? [])
    .filter((c) => c.type === "function" || c.function?.name)
    .map((c, i) => ({
      id: c.id || `call_${i}`,
      type: "function" as const,
      function: {
        name: c.function?.name ?? "",
        arguments: chatToolArgs(c.function?.arguments, c.function?.name ?? ""),
      },
    }));
}

export async function parseChatRequest(
  request: Request,
  locale: SupportedLocale,
): Promise<ParsedChatRequest | Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("請傳送 JSON", 400, "invalid_json");
  }
  const text = chatUserText(body);
  const parsedImage = parseChatImage(body);
  if (!parsedImage.ok) return jsonError(parsedImage.error, 400);
  if (!text && !parsedImage.image) {
    return jsonError("請輸入內容或附上圖片", 400, "chat_input_required");
  }
  const userContent = buildChatUserContent(text, parsedImage.image, locale);
  const priorMessages = chatPrior(body, locale);
  const messages: Record<string, unknown>[] = [
    { role: "system", content: chatSystemPrompt(Date.now(), locale) },
    ...priorMessages,
    { role: "user", content: userContent },
  ];
  const queryOnly = text
    ? chatLooksLikeQuery(text)
    : parsedImage.image !== null;
  const followupImageWrite =
    !parsedImage.image &&
    priorEndedWithImageSummary(priorMessages) &&
    chatLooksLikeImageFollowupConfirm(text);
  const writeLike = text
    ? chatLooksLikeWrite(text) || followupImageWrite
    : false;

  return {
    text,
    parsedImage,
    priorMessages,
    messages,
    queryOnly,
    writeLike,
  };
}

export async function callChatModel<T>(
  ai: Ai,
  routing: ChatModelRouting,
  input: {
    messages: Record<string, unknown>[];
    tools: unknown[];
    toolChoice?: "none";
    stream?: boolean;
  },
): Promise<{ ok: true; value: T } | { ok: false; response: Response }> {
  try {
    const value = await runChatModelWithFallback<T>(ai, routing, input);
    return { ok: true, value };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "模型呼叫失敗";
    return {
      ok: false,
      response: jsonError(detail, 500, "chat_model_error"),
    };
  }
}

async function applyChatToolCalls(input: {
  db: D1Database;
  userId: string;
  principal: UserSessionPrincipal;
  calls: NormalizedChatCall[];
  queryOnly: boolean;
  draft: ChatDraftView | null;
  userText: string;
  locale: SupportedLocale;
}): Promise<{
  draft: ChatDraftView | null;
  toolMessages: ChatToolMessage[];
  terminalRefusal: boolean;
  widgets: ChatReadWidget[];
}> {
  let draft = input.draft;
  let terminalRefusal = false;
  const toolMessages: ChatToolMessage[] = [];
  const collectedWidgets: ChatReadWidget[] = [];
  for (const c of input.calls) {
    if (c.function.name === "propose_finance_event") {
      if (input.queryOnly) {
        toolMessages.push({
          role: "tool",
          tool_call_id: c.id,
          content: localizedChatNote(input.locale, "queryOnly"),
        });
        continue;
      }
      if (draft) {
        toolMessages.push({
          role: "tool",
          tool_call_id: c.id,
          content: localizedChatNote(input.locale, "draftExists"),
        });
        continue;
      }
      const proposed = await proposeFinanceEvent(
        input.db,
        input.userId,
        c.function.arguments,
        Date.now(),
        input.userText,
      );
      if (proposed.ok) {
        draft = proposed.draft;
        toolMessages.push({
          role: "tool",
          tool_call_id: c.id,
          content: JSON.stringify({
            draft: {
              id: proposed.draft.id,
              kind: proposed.draft.kind,
              status: proposed.draft.status,
              fields: proposed.draft.fields,
              missing: proposed.draft.missing,
            },
            note: localizedChatNote(input.locale, "draftPending"),
          }),
        });
      } else {
        if (
          proposed.message === MASTER_DATA_REFUSAL ||
          proposed.message === DRAFT_CAP_REFUSAL ||
          proposed.message === NO_PAYABLE_TANK_REFUSAL
        ) {
          terminalRefusal = true;
        }
        toolMessages.push({
          role: "tool",
          tool_call_id: c.id,
          content: proposed.message,
        });
      }
      continue;
    }
    const read = await runChatReadWithWidget(
      input.db,
      input.userId,
      c.function.name,
      c.function.arguments,
      input.principal,
    );
    toolMessages.push({
      role: "tool",
      tool_call_id: c.id,
      content: read.content,
    });
    if (read.widget) collectedWidgets.push(read.widget);
  }
  return {
    draft,
    toolMessages,
    terminalRefusal,
    widgets: mergeChatReadWidgets(collectedWidgets),
  };
}

export async function runChatToolRounds(input: {
  db: D1Database;
  ai: Ai;
  modelRouting: ChatModelRouting;
  tools: unknown[];
  principal: UserSessionPrincipal;
  parsed: ParsedChatRequest;
  first: ChatModelMessage;
  locale: SupportedLocale;
}): Promise<
  | { ok: true; earlyResponse: Response }
  | {
      ok: true;
      earlyResponse: null;
      conversation: Record<string, unknown>[];
      draft: ChatDraftView | null;
      toolMessages: ChatToolMessage[];
      widgets: ChatReadWidget[];
    }
  | { ok: false; response: Response }
> {
  const { db, ai, modelRouting, tools, principal, parsed, first, locale } =
    input;
  const userId = principal.userId;
  const message = first.choices?.[0]?.message;
  const calls = normalizeChatToolCalls(message?.tool_calls);

  if (
    calls.length === 0 &&
    (parsed.queryOnly ||
      (parsed.parsedImage.image !== null && !parsed.writeLike))
  ) {
    return {
      ok: true,
      earlyResponse: singleChunkSseResponse(message?.content ?? ""),
    };
  }

  // At most two tool rounds: catalog/read first, then one propose if needed.
  // Extra round only for write-looking text that still has no draft, and not after a terminal refusal.
  // Finance tables are never written here; propose only creates a pending draft.
  let draft: ChatDraftView | null = null;
  let terminalRefusal = false;
  const toolMessages: ChatToolMessage[] = [];
  let widgets: ChatReadWidget[] = [];
  const conversation: Record<string, unknown>[] = [...parsed.messages];

  if (calls.length > 0) {
    const firstRound = await applyChatToolCalls({
      db,
      userId,
      principal,
      calls,
      queryOnly: parsed.queryOnly,
      draft: null,
      userText: parsed.text,
      locale,
    });
    draft = firstRound.draft;
    terminalRefusal = firstRound.terminalRefusal;
    widgets = firstRound.widgets;
    toolMessages.push(...firstRound.toolMessages);
    conversation.push(
      {
        role: "assistant",
        content: message?.content ?? "",
        tool_calls: calls,
      },
      ...firstRound.toolMessages,
    );
  } else {
    conversation.push({
      role: "assistant",
      content: message?.content ?? "",
    });
  }

  const firstRoundHasAssistantText = (message?.content?.trim().length ?? 0) > 0;
  const firstRoundProcessedImage =
    parsed.parsedImage.image !== null && firstRoundHasAssistantText;

  if (parsed.writeLike && !draft && !terminalRefusal) {
    if (calls.length === 0) {
      conversation.push({
        role: "system",
        content: localizedChatNote(locale, "retryWrite"),
      });
    }
    const secondMessages = firstRoundProcessedImage
      ? stripImageDataUrlsForFollowup(conversation)
      : conversation;
    const secondResult = await callChatModel<ChatModelMessage>(
      ai,
      modelRouting,
      { messages: secondMessages, tools },
    );
    if (!secondResult.ok) return secondResult;

    const secondMessage = secondResult.value.choices?.[0]?.message;
    const secondCalls = normalizeChatToolCalls(secondMessage?.tool_calls);
    conversation.push({
      role: "assistant",
      content: secondMessage?.content ?? "",
      ...(secondCalls.length > 0 ? { tool_calls: secondCalls } : {}),
    });
    if (secondCalls.length > 0) {
      const secondRound = await applyChatToolCalls({
        db,
        userId,
        principal,
        calls: secondCalls,
        queryOnly: parsed.queryOnly,
        draft,
        userText: parsed.text,
        locale,
      });
      draft = secondRound.draft;
      widgets = mergeChatReadWidgets([...widgets, ...secondRound.widgets]);
      toolMessages.push(...secondRound.toolMessages);
      conversation.push(...secondRound.toolMessages);
    }
  }

  return {
    ok: true,
    earlyResponse: null,
    conversation,
    draft,
    toolMessages,
    widgets,
  };
}

export function buildFinalChatMessages(input: {
  initialLength: number;
  conversation: Record<string, unknown>[];
  hasImage: boolean;
  draft: ChatDraftView | null;
  locale: SupportedLocale;
}): Record<string, unknown>[] {
  const hasCurrentTurnAssistantText = input.conversation
    .slice(input.initialLength)
    .some(
      (m) =>
        m.role === "assistant" &&
        typeof m.content === "string" &&
        m.content.trim().length > 0,
    );
  const finalBaseMessages =
    input.hasImage && (input.draft !== null || hasCurrentTurnAssistantText)
      ? stripImageDataUrlsForFollowup(input.conversation)
      : input.conversation;

  return [
    ...finalBaseMessages,
    {
      role: "system",
      content: localizedChatNote(
        input.locale,
        input.draft ? "postTurnDraft" : "postTurnNoDraft",
      ),
    },
  ];
}

function singleChunkSseResponse(content: string): Response {
  const chunk = { choices: [{ delta: { content } }] };
  return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
    headers: SSE_HEADERS,
  });
}

export function streamChatSseResponse(
  stream: ReadableStream,
  toolMessages: ChatToolMessage[],
  draft: ChatDraftView | null,
  widgets: ChatReadWidget[] = [],
): Response {
  // choices=[] so the bubble never paints this; client keeps it as prior.context.
  // A non-JSON tool string stays a string in this array; the client stringifies the value.
  const toolContext = toolMessages.map((m) => {
    try {
      return JSON.parse(m.content) as unknown;
    } catch {
      return m.content;
    }
  });
  const cappedWidgets = mergeChatReadWidgets(widgets);
  const hasWidgets = cappedWidgets.length > 0;
  const contextPayload =
    draft || hasWidgets
      ? {
          tools: toolContext,
          ...(draft ? { draft } : {}),
          ...(hasWidgets ? { widgets: cappedWidgets } : {}),
        }
      : toolContext;
  const preamble = new TextEncoder().encode(
    `data: ${JSON.stringify({ choices: [], context: contextPayload })}\n\n`,
  );
  // Lock the model stream only after the browser reads the preamble.
  // Reading it earlier can fill the buffer and stall this isolate before the response returns.
  // Keeping `reader ??= stream.getReader()` inside `try` ensures any `getReader()` failure also surfaces via `controller.error`.
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let sentPreamble = false;
  return new Response(
    new ReadableStream({
      async pull(controller) {
        if (!sentPreamble) {
          sentPreamble = true;
          controller.enqueue(preamble);
          return;
        }
        try {
          reader ??= stream.getReader();
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
            return;
          }
          controller.enqueue(value);
        } catch (error) {
          controller.error(error);
        }
      },
      cancel(reason) {
        return reader ? reader.cancel(reason) : stream.cancel(reason);
      },
    }),
    { headers: SSE_HEADERS },
  );
}

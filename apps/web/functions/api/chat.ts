import { authenticate } from "#fn/authn";
import { type ChatModelEnv, resolveChatModelRouting } from "#fn/chatModel";
import { chatReadTools } from "#fn/chatReads";
import {
  buildFinalChatMessages,
  type ChatModelMessage,
  callChatModel,
  parseChatRequest,
  runChatToolRounds,
  streamChatSseResponse,
} from "#fn/chatTurn";
import { chatWriteTools, expireStaleDrafts } from "#fn/chatWrites";
import { resolveRequestLocale } from "#fn/locale";

interface Env extends ChatModelEnv {
  DB: D1Database;
  AI: Ai;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  const principalOrRes = await authenticate(request, env);
  if (principalOrRes instanceof Response) return principalOrRes;
  await expireStaleDrafts(env.DB, principalOrRes.userId);

  const locale = resolveRequestLocale(request);
  const parsed = await parseChatRequest(request, locale);
  if (parsed instanceof Response) return parsed;

  const modelRouting = resolveChatModelRouting(env);
  const tools = [...chatReadTools(), ...chatWriteTools()];

  const firstResult = await callChatModel<ChatModelMessage>(
    env.AI,
    modelRouting,
    { messages: parsed.messages, tools },
  );
  if (!firstResult.ok) return firstResult.response;

  const rounds = await runChatToolRounds({
    db: env.DB,
    ai: env.AI,
    modelRouting,
    tools,
    principal: principalOrRes,
    parsed,
    first: firstResult.value,
    locale,
  });
  if (!rounds.ok) return rounds.response;
  if (rounds.earlyResponse) return rounds.earlyResponse;

  const finalMessages = buildFinalChatMessages({
    initialLength: parsed.messages.length,
    conversation: rounds.conversation,
    hasImage: parsed.parsedImage.image !== null,
    draft: rounds.draft,
    locale,
  });

  const streamResult = await callChatModel<ReadableStream>(
    env.AI,
    modelRouting,
    {
      messages: finalMessages,
      tools,
      toolChoice: "none",
      stream: true,
    },
  );
  if (!streamResult.ok) return streamResult.response;

  return streamChatSseResponse(
    streamResult.value,
    rounds.toolMessages,
    rounds.draft,
    rounds.widgets,
  );
};

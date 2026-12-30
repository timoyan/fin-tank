export const DEFAULT_CHAT_MODEL_PRIMARY = "@cf/google/gemma-4-26b-a4b-it";
export const DEFAULT_CHAT_MODEL_FALLBACK_TEXT = "@cf/zai-org/glm-4.7-flash";
export const DEFAULT_CHAT_MODEL_FALLBACK_VISION =
  "@cf/meta/llama-4-scout-17b-16e-instruct";
// Platform default is 256. There is no unlimited switch.
export const DEFAULT_CHAT_MAX_COMPLETION_TOKENS = 8192;

export interface ChatModelProfile {
  readonly id: string;
  readonly supportsVision: boolean;
  readonly supportsTools: boolean;
  readonly extraParams?: Readonly<Record<string, unknown>>;
}

export interface ChatModelEnv {
  CHAT_MODEL_PRIMARY?: string;
  CHAT_MODEL_FALLBACK_TEXT?: string;
  CHAT_MODEL_FALLBACK_VISION?: string;
}

export interface ChatModelRoutingConfig {
  readonly primary: ChatModelProfile;
  readonly fallbackText: ChatModelProfile;
  readonly fallbackVision: ChatModelProfile;
}

export interface ChatModelCallInput {
  messages: Record<string, unknown>[];
  tools?: readonly unknown[];
  maxCompletionTokens?: number;
  toolChoice?: "none";
  stream?: boolean;
}

export const KNOWN_CHAT_MODEL_PROFILES: Readonly<
  Record<string, ChatModelProfile>
> = {
  [DEFAULT_CHAT_MODEL_PRIMARY]: {
    id: DEFAULT_CHAT_MODEL_PRIMARY,
    supportsVision: true,
    supportsTools: true,
    extraParams: { chat_template_kwargs: { enable_thinking: false } },
  },
  [DEFAULT_CHAT_MODEL_FALLBACK_TEXT]: {
    id: DEFAULT_CHAT_MODEL_FALLBACK_TEXT,
    supportsVision: false,
    supportsTools: true,
  },
  [DEFAULT_CHAT_MODEL_FALLBACK_VISION]: {
    id: DEFAULT_CHAT_MODEL_FALLBACK_VISION,
    supportsVision: true,
    supportsTools: true,
  },
};

function nonEmptyTrimmed(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : fallback;
}

export function resolveChatModelProfile(
  id: string,
  defaultSupportsVision: boolean,
): ChatModelProfile {
  if (Object.hasOwn(KNOWN_CHAT_MODEL_PROFILES, id)) {
    return KNOWN_CHAT_MODEL_PROFILES[id];
  }
  return {
    id,
    supportsVision: defaultSupportsVision,
    supportsTools: true,
  };
}

export function resolveChatModelRouting(
  env?: ChatModelEnv,
): ChatModelRoutingConfig {
  const primaryId = nonEmptyTrimmed(
    env?.CHAT_MODEL_PRIMARY,
    DEFAULT_CHAT_MODEL_PRIMARY,
  );
  const fallbackTextId = nonEmptyTrimmed(
    env?.CHAT_MODEL_FALLBACK_TEXT,
    DEFAULT_CHAT_MODEL_FALLBACK_TEXT,
  );
  const fallbackVisionId = nonEmptyTrimmed(
    env?.CHAT_MODEL_FALLBACK_VISION,
    DEFAULT_CHAT_MODEL_FALLBACK_VISION,
  );
  return {
    primary: resolveChatModelProfile(primaryId, true),
    fallbackText: resolveChatModelProfile(fallbackTextId, false),
    fallbackVision: resolveChatModelProfile(fallbackVisionId, true),
  };
}

export function messagesContainImage(
  messages: readonly Record<string, unknown>[],
): boolean {
  return messages.some((message) => {
    const content = message.content;
    if (!Array.isArray(content)) return false;
    return content.some(
      (part) =>
        typeof part === "object" &&
        part !== null &&
        !Array.isArray(part) &&
        (part as { type?: unknown }).type === "image_url",
    );
  });
}

export function buildChatModelPayload(
  profile: ChatModelProfile,
  input: ChatModelCallInput,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    ...(profile.extraParams ?? {}),
    messages: input.messages,
    max_completion_tokens:
      input.maxCompletionTokens ?? DEFAULT_CHAT_MAX_COMPLETION_TOKENS,
  };
  if (profile.supportsTools && input.tools !== undefined) {
    payload.tools = input.tools;
  }
  if (profile.supportsTools && input.toolChoice !== undefined) {
    payload.tool_choice = input.toolChoice;
  }
  if (input.stream === true) {
    payload.stream = true;
  }
  return payload;
}

export async function runChatModelWithFallback<T>(
  ai: Pick<Ai, "run">,
  routing: ChatModelRoutingConfig,
  input: ChatModelCallInput,
): Promise<T> {
  try {
    return (await ai.run(
      routing.primary.id as never,
      buildChatModelPayload(routing.primary, input) as never,
    )) as T;
  } catch (primaryError) {
    const fallback = messagesContainImage(input.messages)
      ? routing.fallbackVision
      : routing.fallbackText;
    if (fallback.id === routing.primary.id) {
      throw primaryError;
    }
    return (await ai.run(
      fallback.id as never,
      buildChatModelPayload(fallback, input) as never,
    )) as T;
  }
}

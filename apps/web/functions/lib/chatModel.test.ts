/** @vitest-environment node */
import { describe, expect, it, vi } from "vitest";
import {
  buildChatModelPayload,
  type ChatModelProfile,
  DEFAULT_CHAT_MAX_COMPLETION_TOKENS,
  DEFAULT_CHAT_MODEL_FALLBACK_TEXT,
  DEFAULT_CHAT_MODEL_FALLBACK_VISION,
  DEFAULT_CHAT_MODEL_PRIMARY,
  KNOWN_CHAT_MODEL_PROFILES,
  messagesContainImage,
  resolveChatModelProfile,
  resolveChatModelRouting,
  runChatModelWithFallback,
} from "./chatModel";

describe("chatModel profile & routing resolution", () => {
  it("resolves built-in defaults and known profile metadata", () => {
    const routing = resolveChatModelRouting();
    expect(routing.primary).toEqual(
      KNOWN_CHAT_MODEL_PROFILES[DEFAULT_CHAT_MODEL_PRIMARY],
    );
    expect(routing.primary.supportsVision).toBe(true);
    expect(routing.primary.supportsTools).toBe(true);
    expect(routing.primary.extraParams).toEqual({
      chat_template_kwargs: { enable_thinking: false },
    });

    expect(routing.fallbackText).toEqual({
      id: DEFAULT_CHAT_MODEL_FALLBACK_TEXT,
      supportsVision: false,
      supportsTools: true,
    });
    expect(routing.fallbackVision).toEqual({
      id: DEFAULT_CHAT_MODEL_FALLBACK_VISION,
      supportsVision: true,
      supportsTools: true,
    });
  });

  it("trims valid env overrides and falls back on blank or whitespace-only values", () => {
    const routing = resolveChatModelRouting({
      CHAT_MODEL_PRIMARY: "  @cf/custom/primary-model  ",
      CHAT_MODEL_FALLBACK_TEXT: "   ",
      CHAT_MODEL_FALLBACK_VISION: "",
    });
    expect(routing.primary).toEqual({
      id: "@cf/custom/primary-model",
      supportsVision: true,
      supportsTools: true,
    });
    expect(routing.primary.extraParams).toBeUndefined();
    expect(routing.fallbackText.id).toBe(DEFAULT_CHAT_MODEL_FALLBACK_TEXT);
    expect(routing.fallbackVision.id).toBe(DEFAULT_CHAT_MODEL_FALLBACK_VISION);
  });

  it("resolves known model metadata when specified via env override", () => {
    const routing = resolveChatModelRouting({
      CHAT_MODEL_PRIMARY: ` ${DEFAULT_CHAT_MODEL_FALLBACK_VISION} `,
      CHAT_MODEL_FALLBACK_TEXT: DEFAULT_CHAT_MODEL_PRIMARY,
      CHAT_MODEL_FALLBACK_VISION: "@cf/custom/vision-model",
    });
    expect(routing.primary).toEqual(
      KNOWN_CHAT_MODEL_PROFILES[DEFAULT_CHAT_MODEL_FALLBACK_VISION],
    );
    expect(routing.fallbackText).toEqual(
      KNOWN_CHAT_MODEL_PROFILES[DEFAULT_CHAT_MODEL_PRIMARY],
    );
    expect(routing.fallbackVision).toEqual({
      id: "@cf/custom/vision-model",
      supportsVision: true,
      supportsTools: true,
    });
    expect(routing.fallbackVision.extraParams).toBeUndefined();
  });

  it("returns safe default for unknown custom or prototype-like model IDs without leaking extraParams", () => {
    const custom = resolveChatModelProfile("@cf/vendor/text-only", false);
    expect(custom).toEqual({
      id: "@cf/vendor/text-only",
      supportsVision: false,
      supportsTools: true,
    });
    expect(custom.extraParams).toBeUndefined();

    const protoKey = resolveChatModelProfile("toString", false);
    expect(protoKey).toEqual({
      id: "toString",
      supportsVision: false,
      supportsTools: true,
    });
  });
});

describe("messagesContainImage", () => {
  it("returns false for text-only messages", () => {
    expect(
      messagesContainImage([
        { role: "system", content: "sys" },
        { role: "user", content: "hello" },
      ]),
    ).toBe(false);
  });

  it("returns true when any multipart message includes an image_url object part", () => {
    expect(
      messagesContainImage([
        {
          role: "user",
          content: [
            { type: "text", text: "What is this receipt?" },
            {
              type: "image_url",
              image_url: { url: "data:image/png;base64,abc" },
            },
          ],
        },
      ]),
    ).toBe(true);
  });

  it("returns false for stripped-placeholder multipart messages and non-object parts", () => {
    expect(
      messagesContainImage([
        {
          role: "user",
          content: [
            { type: "text", text: "[Attached image omitted in follow-up]" },
            null,
            "image_url",
            ["image_url"],
          ],
        },
      ]),
    ).toBe(false);
  });
});

describe("buildChatModelPayload", () => {
  const sampleTools = [
    { type: "function", function: { name: "get_balances" } },
  ];
  const sampleMessages = [{ role: "user", content: "hi" }];

  it("includes extraParams only on profiles that declare them", () => {
    const primaryPayload = buildChatModelPayload(
      KNOWN_CHAT_MODEL_PROFILES[DEFAULT_CHAT_MODEL_PRIMARY],
      { messages: sampleMessages, tools: sampleTools },
    );
    expect(primaryPayload).toEqual({
      messages: sampleMessages,
      max_completion_tokens: DEFAULT_CHAT_MAX_COMPLETION_TOKENS,
      chat_template_kwargs: { enable_thinking: false },
      tools: sampleTools,
    });

    const fallbackPayload = buildChatModelPayload(
      KNOWN_CHAT_MODEL_PROFILES[DEFAULT_CHAT_MODEL_FALLBACK_TEXT],
      { messages: sampleMessages, tools: sampleTools },
    );
    expect(fallbackPayload).toEqual({
      messages: sampleMessages,
      max_completion_tokens: DEFAULT_CHAT_MAX_COMPLETION_TOKENS,
      tools: sampleTools,
    });
    expect("chat_template_kwargs" in fallbackPayload).toBe(false);
  });

  it("omits tools and tool_choice when supportsTools is false", () => {
    const noToolsProfile: ChatModelProfile = {
      id: "@cf/custom/no-tools",
      supportsVision: false,
      supportsTools: false,
    };
    const payload = buildChatModelPayload(noToolsProfile, {
      messages: sampleMessages,
      tools: sampleTools,
      maxCompletionTokens: 2048,
      toolChoice: "none",
      stream: true,
    });
    expect(payload).toEqual({
      messages: sampleMessages,
      max_completion_tokens: 2048,
      stream: true,
    });
    expect("tools" in payload).toBe(false);
    expect("tool_choice" in payload).toBe(false);
  });

  it("does not allow extraParams to overwrite messages or max_completion_tokens", () => {
    const profile: ChatModelProfile = {
      id: "@cf/custom/override-attempt",
      supportsVision: false,
      supportsTools: true,
      extraParams: {
        messages: [{ role: "system", content: "injected" }],
        max_completion_tokens: 1,
        custom_flag: true,
      },
    };
    const payload = buildChatModelPayload(profile, {
      messages: sampleMessages,
      maxCompletionTokens: 4096,
    });
    expect(payload.messages).toEqual(sampleMessages);
    expect(payload.max_completion_tokens).toBe(4096);
    expect(payload.custom_flag).toBe(true);
  });

  it("omits stream when stream is false or undefined", () => {
    const payload = buildChatModelPayload(
      KNOWN_CHAT_MODEL_PROFILES[DEFAULT_CHAT_MODEL_FALLBACK_VISION],
      { messages: sampleMessages, stream: false },
    );
    expect("stream" in payload).toBe(false);
    expect("tool_choice" in payload).toBe(false);
    expect("tools" in payload).toBe(false);
  });
});

describe("runChatModelWithFallback", () => {
  it("returns primary result when healthy without invoking fallback", async () => {
    const run = vi.fn().mockResolvedValueOnce({ ok: "primary" });
    const routing = resolveChatModelRouting();

    const result = await runChatModelWithFallback(
      { run } as unknown as Pick<Ai, "run">,
      routing,
      { messages: [{ role: "user", content: "hi" }] },
    );

    expect(result).toEqual({ ok: "primary" });
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0]?.[0]).toBe(DEFAULT_CHAT_MODEL_PRIMARY);
    expect(run.mock.calls[0]?.[1]).toMatchObject({
      chat_template_kwargs: { enable_thinking: false },
    });
  });

  it("falls back to text model for text-only messages without leaking primary extraParams", async () => {
    const run = vi
      .fn()
      .mockRejectedValueOnce(new Error("primary 503"))
      .mockResolvedValueOnce({ ok: "fallback-text" });
    const routing = resolveChatModelRouting();

    const result = await runChatModelWithFallback(
      { run } as unknown as Pick<Ai, "run">,
      routing,
      { messages: [{ role: "user", content: "hello" }] },
    );

    expect(result).toEqual({ ok: "fallback-text" });
    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[0]?.[0]).toBe(DEFAULT_CHAT_MODEL_PRIMARY);
    expect(run.mock.calls[1]?.[0]).toBe(DEFAULT_CHAT_MODEL_FALLBACK_TEXT);
    expect(run.mock.calls[1]?.[1]).not.toHaveProperty("chat_template_kwargs");
  });

  it("falls back to vision model when messages contain image_url", async () => {
    const run = vi
      .fn()
      .mockRejectedValueOnce(new Error("primary timeout"))
      .mockResolvedValueOnce({ ok: "fallback-vision" });
    const routing = resolveChatModelRouting();

    const result = await runChatModelWithFallback(
      { run } as unknown as Pick<Ai, "run">,
      routing,
      {
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: "analyze" },
              {
                type: "image_url",
                image_url: { url: "data:image/png;base64,AAA" },
              },
            ],
          },
        ],
      },
    );

    expect(result).toEqual({ ok: "fallback-vision" });
    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[1]?.[0]).toBe(DEFAULT_CHAT_MODEL_FALLBACK_VISION);
    expect(run.mock.calls[1]?.[1]).not.toHaveProperty("chat_template_kwargs");
  });

  it("falls back to text model after image_url has been stripped to a text placeholder", async () => {
    const run = vi
      .fn()
      .mockRejectedValueOnce("non-error failure")
      .mockResolvedValueOnce({ ok: "fallback-text-after-strip" });
    const routing = resolveChatModelRouting();

    const result = await runChatModelWithFallback(
      { run } as unknown as Pick<Ai, "run">,
      routing,
      {
        messages: [
          {
            role: "user",
            content: [{ type: "text", text: "[image stripped]" }],
          },
        ],
      },
    );

    expect(result).toEqual({ ok: "fallback-text-after-strip" });
    expect(run.mock.calls[1]?.[0]).toBe(DEFAULT_CHAT_MODEL_FALLBACK_TEXT);
  });

  it("short-circuits without duplicate call when fallback id equals primary id", async () => {
    const primaryError = new Error("primary down");
    const run = vi.fn().mockRejectedValueOnce(primaryError);
    const routing = resolveChatModelRouting({
      CHAT_MODEL_FALLBACK_TEXT: DEFAULT_CHAT_MODEL_PRIMARY,
    });

    await expect(
      runChatModelWithFallback({ run } as unknown as Pick<Ai, "run">, routing, {
        messages: [{ role: "user", content: "hello" }],
      }),
    ).rejects.toBe(primaryError);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("propagates fallback error when both primary and fallback fail", async () => {
    const fallbackError = new Error("fallback 500");
    const run = vi
      .fn()
      .mockRejectedValueOnce(new Error("primary 503"))
      .mockRejectedValueOnce(fallbackError);
    const routing = resolveChatModelRouting();

    await expect(
      runChatModelWithFallback({ run } as unknown as Pick<Ai, "run">, routing, {
        messages: [{ role: "user", content: "hello" }],
      }),
    ).rejects.toBe(fallbackError);
    expect(run).toHaveBeenCalledTimes(2);
  });
});

import { describe, expect, it } from "vitest";
import { chatSystemPrompt } from "./tools";

describe("chatSystemPrompt", () => {
  const fixedNow = Date.UTC(2026, 11, 30, 4, 0, 0);

  it("returns English system prompt preserving tool guardrails when locale is en", () => {
    const prompt = chatSystemPrompt(fixedNow, "en");
    expect(prompt).toContain("Today is 2026-12 (Asia/Taipei)");
    expect(prompt).toContain("Always reply in English.");
    expect(prompt).toContain("propose_finance_event");
    expect(prompt).toContain("get_portfolio_holdings");
    expect(prompt).toContain("get_net_worth_history");
    expect(prompt).toContain("/personal?tx=<id>");
    expect(prompt).not.toContain("今天是");
  });

  it("returns Traditional Chinese system prompt when locale is zh-TW or omitted", () => {
    const zh = chatSystemPrompt(fixedNow, "zh-TW");
    expect(zh).toContain("今天是 2026-12（台北）");
    expect(zh).toContain("propose_finance_event");
    expect(zh).toContain("/personal?tx=<id>");

    const def = chatSystemPrompt(fixedNow);
    expect(def).toBe(zh);
  });
});

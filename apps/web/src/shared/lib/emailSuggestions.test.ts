import { describe, expect, it } from "vitest";
import {
  DEFAULT_EMAIL_DOMAINS,
  getEmailSuffixSuggestions,
} from "@/shared/lib/emailSuggestions";

describe("getEmailSuffixSuggestions", () => {
  it("returns empty array for empty or whitespace-containing input", () => {
    expect(getEmailSuffixSuggestions("")).toEqual([]);
    expect(getEmailSuffixSuggestions("alice smith")).toEqual([]);
    expect(getEmailSuffixSuggestions("alice\t@gm")).toEqual([]);
    expect(getEmailSuffixSuggestions(" alice")).toEqual([]);
  });

  it("handles input without @ differently in always vs at mode", () => {
    const always = getEmailSuffixSuggestions("alice", { mode: "always" });
    expect(always).toHaveLength(DEFAULT_EMAIL_DOMAINS.length);
    expect(always[0]).toEqual({
      domain: "gmail.com",
      value: "alice@gmail.com",
      label: "@gmail.com",
    });

    expect(getEmailSuffixSuggestions("alice", { mode: "at" })).toEqual([]);
  });

  it("defaults to always mode when options are omitted", () => {
    expect(getEmailSuffixSuggestions("bob")).toHaveLength(
      DEFAULT_EMAIL_DOMAINS.length,
    );
  });

  it("returns empty array for bare @ or multiple @", () => {
    expect(getEmailSuffixSuggestions("@")).toEqual([]);
    expect(getEmailSuffixSuggestions("@gmail")).toEqual([]);
    expect(getEmailSuffixSuggestions("alice@bob@gm")).toEqual([]);
  });

  it("returns all domains when @ is typed with empty domain part", () => {
    const res = getEmailSuffixSuggestions("alice@", { mode: "at" });
    expect(res).toHaveLength(DEFAULT_EMAIL_DOMAINS.length);
    expect(res[1]).toEqual({
      domain: "icloud.com",
      value: "alice@icloud.com",
      label: "@icloud.com",
    });
  });

  it("filters by case-insensitive domain prefix", () => {
    const res = getEmailSuffixSuggestions("alice@GM");
    expect(res).toEqual([
      {
        domain: "gmail.com",
        value: "alice@gmail.com",
        label: "@gmail.com",
      },
    ]);
  });

  it("auto-hides on exact domain match (case-insensitive)", () => {
    expect(getEmailSuffixSuggestions("alice@gmail.com")).toEqual([]);
    expect(getEmailSuffixSuggestions("alice@GMAIL.COM")).toEqual([]);
  });

  it("supports custom domain lists", () => {
    const res = getEmailSuffixSuggestions("alice@c", {
      domains: ["company.tw", "gmail.com"],
    });
    expect(res).toEqual([
      {
        domain: "company.tw",
        value: "alice@company.tw",
        label: "@company.tw",
      },
    ]);
  });
});

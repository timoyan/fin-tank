import { describe, expect, it } from "vitest";
import {
  moneySplitsMissingUserId,
  moneySplitsValid,
  moneySplitsWrongAmountType,
} from "@/shared/validation/fixtures/ledgerSplits";
import { MoneySplitsArraySchema } from "./ledgerSplits";
import { safeParseSchema } from "./parse";

describe("frontend MoneySplitsArraySchema", () => {
  it("mirrors strict write-gate rules", () => {
    expect(safeParseSchema(MoneySplitsArraySchema, moneySplitsValid).ok).toBe(
      true,
    );
    expect(
      safeParseSchema(MoneySplitsArraySchema, moneySplitsMissingUserId).ok,
    ).toBe(false);
    expect(
      safeParseSchema(MoneySplitsArraySchema, moneySplitsWrongAmountType).ok,
    ).toBe(false);
  });
});

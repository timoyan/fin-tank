/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import {
  moneySplitsEmptyUserId,
  moneySplitsMissingUserId,
  moneySplitsNotArray,
  moneySplitsValid,
  moneySplitsWithExtraField,
  moneySplitsWrongAmountType,
} from "../../../src/shared/validation/fixtures/ledgerSplits";
import { MoneySplitsArraySchema } from "./ledgerSplits";
import { safeParseSchema } from "./parse";

describe("MoneySplitsArraySchema", () => {
  it("accepts valid arrays and unknown element fields", () => {
    expect(safeParseSchema(MoneySplitsArraySchema, moneySplitsValid).ok).toBe(
      true,
    );
    expect(
      safeParseSchema(MoneySplitsArraySchema, moneySplitsWithExtraField).ok,
    ).toBe(true);
    expect(safeParseSchema(MoneySplitsArraySchema, []).ok).toBe(true);
  });

  it("rejects non-array and malformed elements", () => {
    expect(
      safeParseSchema(MoneySplitsArraySchema, moneySplitsNotArray).ok,
    ).toBe(false);
    expect(
      safeParseSchema(MoneySplitsArraySchema, moneySplitsMissingUserId).ok,
    ).toBe(false);
    expect(
      safeParseSchema(MoneySplitsArraySchema, moneySplitsWrongAmountType).ok,
    ).toBe(false);
    expect(
      safeParseSchema(MoneySplitsArraySchema, moneySplitsEmptyUserId).ok,
    ).toBe(false);
  });
});

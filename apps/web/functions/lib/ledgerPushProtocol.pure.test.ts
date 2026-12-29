import { describe, expect, it } from "vitest";
import {
  buildLedgerDirtyMessage,
  buildPersonalDirtyMessage,
  buildPortfolioDirtyMessage,
  encodeLedgerPushMessage,
  parseLedgerPushClientMessage,
  parseLedgerPushServerMessage,
} from "./ledgerPushProtocol";

describe("ledgerPushProtocol", () => {
  it("round-trips ping", () => {
    const raw = encodeLedgerPushMessage({ type: "ping" });
    expect(parseLedgerPushClientMessage(raw)).toEqual({ type: "ping" });
  });

  it("parses hello／pong／ledger_dirty／portfolio_dirty", () => {
    expect(
      parseLedgerPushServerMessage(
        encodeLedgerPushMessage({ type: "hello", at: 1 }),
      ),
    ).toEqual({ type: "hello", at: 1 });
    expect(
      parseLedgerPushServerMessage(
        encodeLedgerPushMessage({ type: "pong", at: 2 }),
      ),
    ).toEqual({ type: "pong", at: 2 });
    expect(
      parseLedgerPushServerMessage(
        encodeLedgerPushMessage({
          type: "ledger_dirty",
          ledgerIds: ["a", "b"],
          at: 3,
        }),
      ),
    ).toEqual({ type: "ledger_dirty", ledgerIds: ["a", "b"], at: 3 });
    expect(
      parseLedgerPushServerMessage(
        encodeLedgerPushMessage({
          type: "portfolio_dirty",
          bookIds: ["B1"],
          at: 4,
        }),
      ),
    ).toEqual({ type: "portfolio_dirty", bookIds: ["B1"], at: 4 });
  });

  it("rejects garbage", () => {
    expect(parseLedgerPushClientMessage("not-json")).toBeNull();
    expect(parseLedgerPushClientMessage('{"type":"nope"}')).toBeNull();
    expect(parseLedgerPushServerMessage("")).toBeNull();
    expect(parseLedgerPushClientMessage(new ArrayBuffer(0))).toBeNull();
  });

  it("buildLedgerDirtyMessage dedupes ids", () => {
    expect(buildLedgerDirtyMessage(["x", "x", "", "y"]).ledgerIds).toEqual([
      "x",
      "y",
    ]);
  });

  it("buildPortfolioDirtyMessage dedupes ids", () => {
    expect(buildPortfolioDirtyMessage(["x", "x", "", "y"]).bookIds).toEqual([
      "x",
      "y",
    ]);
  });

  it("parses and builds personal_dirty", () => {
    expect(
      parseLedgerPushServerMessage(
        encodeLedgerPushMessage({
          type: "personal_dirty",
          domains: ["transactions", "stats"],
          at: 5,
        }),
      ),
    ).toEqual({
      type: "personal_dirty",
      domains: ["transactions", "stats"],
      at: 5,
    });
    expect(
      buildPersonalDirtyMessage(["funding", "funding", ""], 7).domains,
    ).toEqual(["funding"]);
  });
});

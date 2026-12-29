import { describe, expect, it } from "vitest";
import { parseLedgerPushServerMessage } from "./ledgerPushProtocol";

describe("ledgerPushProtocol (client)", () => {
  it("parses dirty payloads", () => {
    expect(
      parseLedgerPushServerMessage(
        JSON.stringify({
          type: "ledger_dirty",
          ledgerIds: ["L1"],
          at: 9,
        }),
      ),
    ).toEqual({ type: "ledger_dirty", ledgerIds: ["L1"], at: 9 });
    expect(
      parseLedgerPushServerMessage(
        JSON.stringify({
          type: "portfolio_dirty",
          bookIds: ["B1"],
          at: 8,
        }),
      ),
    ).toEqual({ type: "portfolio_dirty", bookIds: ["B1"], at: 8 });
    expect(
      parseLedgerPushServerMessage(
        JSON.stringify({
          type: "personal_dirty",
          domains: ["funding", "stats"],
          at: 7,
        }),
      ),
    ).toEqual({
      type: "personal_dirty",
      domains: ["funding", "stats"],
      at: 7,
    });
  });

  it("returns null on invalid", () => {
    expect(parseLedgerPushServerMessage("{")).toBeNull();
    expect(parseLedgerPushServerMessage('{"type":"x"}')).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import {
  getShareLedgerReadsReady,
  setShareLedgerReadsReady,
} from "./shareLedgerReadsGate";

describe("shareLedgerReadsGate", () => {
  it("toggles ready for /share ledger reads", () => {
    setShareLedgerReadsReady(false);
    expect(getShareLedgerReadsReady()).toBe(false);
    setShareLedgerReadsReady(true);
    expect(getShareLedgerReadsReady()).toBe(true);
  });
});

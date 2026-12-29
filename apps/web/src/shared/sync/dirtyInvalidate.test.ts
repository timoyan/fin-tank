import { describe, expect, it } from "vitest";
import {
  domainsFromSharedDirtyKinds,
  personalDomainsFromDirtyPayload,
} from "./dirtyInvalidate";

describe("domainsFromSharedDirtyKinds", () => {
  it("maps ledger-only", () => {
    expect(domainsFromSharedDirtyKinds({ ledger: true })).toEqual(["ledgers"]);
  });

  it("maps portfolio-only", () => {
    expect(domainsFromSharedDirtyKinds({ portfolio: true })).toEqual([
      "portfolio",
    ]);
  });

  it("maps both", () => {
    expect(
      domainsFromSharedDirtyKinds({ ledger: true, portfolio: true }),
    ).toEqual(["ledgers", "portfolio"]);
  });

  it("maps empty", () => {
    expect(domainsFromSharedDirtyKinds({})).toEqual([]);
  });
});

describe("personalDomainsFromDirtyPayload", () => {
  it("keeps personal domains and drops shared／unknown", () => {
    expect(
      personalDomainsFromDirtyPayload([
        "transactions",
        "ledgers",
        "portfolio",
        "nope",
        "stats",
      ]),
    ).toEqual(["transactions", "stats"]);
  });
});

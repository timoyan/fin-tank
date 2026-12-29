import { describe, expect, it } from "vitest";
import {
  computeSyncInvalidate,
  domainsForScope,
  isSyncInvalidateDomain,
  parseSyncDomainVersions,
  personalDomainsFromOutboundChanges,
  type SyncInvalidateDomain,
  type SyncInvalidateProbe,
  type SyncInvalidateScope,
} from "#fn/syncInvalidate";

describe("computeSyncInvalidate", () => {
  it("emits full personal domain set when since === 0", () => {
    expect(
      computeSyncInvalidate({
        scope: "personal",
        since: 0,
        probes: [],
        healTimestamp: 5000,
      }).invalidate,
    ).toEqual(domainsForScope("personal"));
  });

  it("fills heal versions from healTimestamp", () => {
    const { versions } = computeSyncInvalidate({
      scope: "ledgers",
      since: 0,
      probes: [],
      healTimestamp: 9001,
    });
    expect(versions).toEqual({ ledgers: 9001, portfolio: 9001 });
  });

  it("emits ledgers+portfolio when since === 0 and scope ledgers", () => {
    expect(
      computeSyncInvalidate({
        scope: "ledgers",
        since: 0,
        probes: [],
      }).invalidate,
    ).toEqual(["ledgers", "portfolio"]);
  });

  it("unions probe hits within scope for incremental since", () => {
    const probes: SyncInvalidateProbe[] = [
      { domain: "funding", maxUpdatedAt: 1200 },
      { domain: "loans", maxUpdatedAt: null },
      { domain: "ledgers", maxUpdatedAt: 1300 },
      { domain: "funding", maxUpdatedAt: 1250 },
    ];
    const { invalidate, versions } = computeSyncInvalidate({
      scope: "personal",
      since: 1000,
      probes,
    });
    expect(invalidate).toEqual(["funding"]);
    expect(versions).toEqual({ funding: 1250 });
  });

  it("includes shared domains on all scope", () => {
    expect(
      computeSyncInvalidate({
        scope: "all",
        since: 1000,
        probes: [
          { domain: "stats", maxUpdatedAt: 1100 },
          { domain: "portfolio", maxUpdatedAt: 1200 },
        ],
      }).invalidate,
    ).toEqual(["stats", "portfolio"]);
  });

  it("drops domains when client watermark is caught up (114)", () => {
    const { invalidate, versions } = computeSyncInvalidate({
      scope: "personal",
      since: 1000,
      probes: [
        { domain: "funding", maxUpdatedAt: 1500 },
        { domain: "stats", maxUpdatedAt: 1600 },
      ],
      clientVersions: { funding: 1500, stats: 1400 },
    });
    expect(invalidate).toEqual(["stats"]);
    expect(versions).toEqual({ stats: 1600 });
  });

  it("ignores client versions on heal", () => {
    const { invalidate } = computeSyncInvalidate({
      scope: "personal",
      since: 0,
      probes: [],
      clientVersions: { funding: 99999 },
      healTimestamp: 1,
    });
    expect(invalidate).toContain("funding");
  });
});

describe("parseSyncDomainVersions", () => {
  it("parses JSON string and object; drops bad keys", () => {
    expect(parseSyncDomainVersions('{"funding":10,"nope":1}')).toEqual({
      funding: 10,
    });
    expect(parseSyncDomainVersions({ stats: 3, loans: "x" })).toEqual({
      stats: 3,
    });
    expect(parseSyncDomainVersions("not-json")).toEqual({});
  });
});

describe("isSyncInvalidateDomain", () => {
  it("accepts known tokens and rejects unknown", () => {
    expect(isSyncInvalidateDomain("funding")).toBe(true);
    expect(isSyncInvalidateDomain("nope")).toBe(false);
    const sample: SyncInvalidateDomain = "schedules";
    expect(isSyncInvalidateDomain(sample)).toBe(true);
    const scope: SyncInvalidateScope = "all";
    expect(domainsForScope(scope).length).toBeGreaterThan(2);
  });
});

describe("personalDomainsFromOutboundChanges", () => {
  it("maps personal entities and drops shared", () => {
    expect(
      personalDomainsFromOutboundChanges({
        transactions: [{}],
        ledgers: [{}],
        portfolioBooks: [{}],
      }),
    ).toEqual(["transactions", "stats", "funding"]);
  });

  it("maps retirement keys to the retirement domain", () => {
    for (const key of [
      "retirementPlans",
      "retirementExternalAssets",
      "retirementCashflowEvents",
    ]) {
      expect(personalDomainsFromOutboundChanges({ [key]: [{}] })).toEqual([
        "retirement",
      ]);
    }
  });
});

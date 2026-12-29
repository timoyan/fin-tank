import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { queryKeys } from "@/shared/api/queryKeys";
import {
  applySyncInvalidate,
  domainsFromOutboundChanges,
  mapSyncInvalidateToQueryKeys,
  parseSyncDomainVersions,
  parseSyncInvalidateList,
} from "@/shared/sync/syncInvalidate";

describe("parseSyncInvalidateList", () => {
  it("filters unknown tokens and dedupes", () => {
    expect(
      parseSyncInvalidateList([
        "funding",
        "nope",
        "funding",
        1,
        "ledgers",
        null,
      ]),
    ).toEqual(["funding", "ledgers"]);
  });

  it("returns [] for non-arrays", () => {
    expect(parseSyncInvalidateList(undefined)).toEqual([]);
    expect(parseSyncInvalidateList("funding")).toEqual([]);
  });
});

describe("parseSyncDomainVersions", () => {
  it("keeps known domains and drops bad values", () => {
    expect(
      parseSyncDomainVersions({ funding: 10, nope: 1, stats: -1 }),
    ).toEqual({ funding: 10 });
  });
});

describe("mapSyncInvalidateToQueryKeys", () => {
  it("maps domains to existing key prefixes", () => {
    const keys = mapSyncInvalidateToQueryKeys([
      "funding",
      "stats",
      "ledgers",
      "portfolio",
      "categories",
    ]);
    expect(keys).toContainEqual(queryKeys.personal.catalog.banks);
    expect(keys).toContainEqual(queryKeys.personal.stats.all);
    expect(keys).toContainEqual(queryKeys.shared.ledgers.all);
    expect(keys).toContainEqual(queryKeys.shared.portfolio.all);
    expect(keys).toContainEqual(queryKeys.personal.catalog.categories);
    expect(keys).toContainEqual(
      queryKeys.personal.catalog.ledgerCategoryTemplates,
    );
  });
});

describe("applySyncInvalidate", () => {
  it("invalidates each mapped key", () => {
    const client = new QueryClient();
    const spy = vi.spyOn(client, "invalidateQueries");
    applySyncInvalidate(client, ["schedules", "billPayments"]);
    const got = spy.mock.calls.map((c) => JSON.stringify(c[0]?.queryKey));
    expect(got).toContain(JSON.stringify(queryKeys.personal.catalog.schedules));
    expect(got).toContain(
      JSON.stringify(queryKeys.personal.catalog.bankBillPayments),
    );
  });
});

describe("domainsFromOutboundChanges", () => {
  it("maps cash transactions to transactions+stats+funding", () => {
    expect(
      domainsFromOutboundChanges({
        transactions: [{ id: "t1" }],
      }),
    ).toEqual(["transactions", "stats", "funding"]);
  });

  it("maps funding catalog edits to funding+stats", () => {
    expect(
      domainsFromOutboundChanges({
        fundingLocations: [{ id: "cash" }],
      }),
    ).toEqual(["funding", "stats"]);
  });

  it("maps instruments to instruments+stats", () => {
    expect(
      domainsFromOutboundChanges({
        instruments: [{ id: "i1" }],
        positions: [],
      }),
    ).toEqual(["instruments", "stats"]);
  });

  it("ignores empty arrays", () => {
    expect(
      domainsFromOutboundChanges({
        transactions: [],
        ledgers: [{ id: "L1" }],
      }),
    ).toEqual(["ledgers"]);
  });
});

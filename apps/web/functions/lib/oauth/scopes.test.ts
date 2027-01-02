/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import {
  ALL_SCOPES,
  formatScopes,
  hasScope,
  intersectScopes,
  parseScopes,
  SCOPE_FINANCE_CATEGORIES_CREATE,
  SCOPE_FINANCE_LEDGER_EXPENSES_CREATE,
  SCOPE_FINANCE_LEDGERS_READ,
  SCOPE_FINANCE_PORTFOLIO_BOOKS_READ,
  SCOPE_FINANCE_READ,
  SCOPE_FINANCE_TX_CREATE,
  scopesSupported,
} from "./scopes";

describe("oauth scopes", () => {
  it("parses known scopes and drops unknowns", () => {
    expect(
      parseScopes(
        "finance:read finance:transactions:create finance:categories:create finance:ledgers:read finance:ledger-expenses:create unknown",
      ),
    ).toEqual([
      SCOPE_FINANCE_READ,
      SCOPE_FINANCE_TX_CREATE,
      SCOPE_FINANCE_CATEGORIES_CREATE,
      SCOPE_FINANCE_LEDGERS_READ,
      SCOPE_FINANCE_LEDGER_EXPENSES_CREATE,
    ]);
    expect(parseScopes("")).toEqual([]);
    expect(parseScopes("not-a-scope")).toEqual([]);
  });

  it("lists shared-ledger scopes after the personal scopes", () => {
    expect(scopesSupported()).toEqual([
      SCOPE_FINANCE_READ,
      SCOPE_FINANCE_TX_CREATE,
      SCOPE_FINANCE_CATEGORIES_CREATE,
      SCOPE_FINANCE_LEDGERS_READ,
      SCOPE_FINANCE_LEDGER_EXPENSES_CREATE,
      SCOPE_FINANCE_PORTFOLIO_BOOKS_READ,
    ]);
  });

  it("intersect and hasScope", () => {
    expect(intersectScopes(ALL_SCOPES, [SCOPE_FINANCE_READ])).toEqual([
      SCOPE_FINANCE_READ,
    ]);
    expect(hasScope([SCOPE_FINANCE_READ], SCOPE_FINANCE_TX_CREATE)).toBe(false);
    expect(
      hasScope([SCOPE_FINANCE_TX_CREATE], SCOPE_FINANCE_CATEGORIES_CREATE),
    ).toBe(false);
    expect(formatScopes([SCOPE_FINANCE_READ])).toBe("finance:read");
  });
});

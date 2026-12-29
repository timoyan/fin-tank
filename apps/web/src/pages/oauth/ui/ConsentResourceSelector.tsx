import { useMemo, useState } from "react";
import type {
  GrantResourceConstraints,
  OAuthAvailableResources,
} from "@/shared/oauth/oauthApi";

type ConsentResourceSelectorProps = {
  resources: OAuthAvailableResources;
  value: GrantResourceConstraints | null;
  onChange: (next: GrantResourceConstraints | null) => void;
};

const FILTER_THRESHOLD = 6;

function buildNextConstraints(
  fundingIds: string[] | undefined,
  ledgerIds: string[] | undefined,
): GrantResourceConstraints | null {
  if (fundingIds === undefined && ledgerIds === undefined) return null;
  const out: GrantResourceConstraints = {};
  if (fundingIds !== undefined) out.fundingIds = fundingIds;
  if (ledgerIds !== undefined) out.ledgerIds = ledgerIds;
  return out;
}

export function ConsentResourceSelector({
  resources,
  value,
  onChange,
}: ConsentResourceSelectorProps) {
  const [fundingQuery, setFundingQuery] = useState("");
  const [ledgerQuery, setLedgerQuery] = useState("");

  const fundingRestricted = value?.fundingIds !== undefined;
  const selectedFundings = value?.fundingIds ?? [];
  const ledgerRestricted = value?.ledgerIds !== undefined;
  const selectedLedgers = value?.ledgerIds ?? [];

  const showFundingFilter =
    resources.funding_locations.length > FILTER_THRESHOLD;
  const showLedgerFilter = resources.shared_ledgers.length > FILTER_THRESHOLD;

  const filteredFundings = useMemo(() => {
    const q = fundingQuery.trim().toLowerCase();
    if (!q) return resources.funding_locations;
    return resources.funding_locations.filter(
      (loc) =>
        loc.name.toLowerCase().includes(q) ||
        (loc.bank_name ? loc.bank_name.toLowerCase().includes(q) : false) ||
        (loc.currency ? loc.currency.toLowerCase().includes(q) : false),
    );
  }, [fundingQuery, resources.funding_locations]);

  const filteredLedgers = useMemo(() => {
    const q = ledgerQuery.trim().toLowerCase();
    if (!q) return resources.shared_ledgers;
    return resources.shared_ledgers.filter((ledger) =>
      ledger.name.toLowerCase().includes(q),
    );
  }, [ledgerQuery, resources.shared_ledgers]);

  const hasAnyResource =
    resources.funding_locations.length > 0 ||
    resources.shared_ledgers.length > 0;
  if (!hasAnyResource) return null;

  const toggleFundingMode = (restricted: boolean) => {
    const nextFundings = restricted ? [] : undefined;
    if (!restricted) setFundingQuery("");
    onChange(buildNextConstraints(nextFundings, value?.ledgerIds));
  };

  const toggleFundingId = (id: string, checked: boolean) => {
    const current = new Set(selectedFundings);
    if (checked) current.add(id);
    else current.delete(id);
    onChange(buildNextConstraints([...current], value?.ledgerIds));
  };

  const selectAllVisibleFundings = () => {
    const merged = new Set(selectedFundings);
    for (const loc of filteredFundings) {
      merged.add(loc.id);
    }
    onChange(buildNextConstraints([...merged], value?.ledgerIds));
  };

  const clearFundings = () => {
    onChange(buildNextConstraints([], value?.ledgerIds));
  };

  const toggleLedgerMode = (restricted: boolean) => {
    const nextLedgers = restricted ? [] : undefined;
    if (!restricted) setLedgerQuery("");
    onChange(buildNextConstraints(value?.fundingIds, nextLedgers));
  };

  const toggleLedgerId = (id: string, checked: boolean) => {
    const current = new Set(selectedLedgers);
    if (checked) current.add(id);
    else current.delete(id);
    onChange(buildNextConstraints(value?.fundingIds, [...current]));
  };

  const selectAllVisibleLedgers = () => {
    const merged = new Set(selectedLedgers);
    for (const ledger of filteredLedgers) {
      merged.add(ledger.id);
    }
    onChange(buildNextConstraints(value?.fundingIds, [...merged]));
  };

  const clearLedgers = () => {
    onChange(buildNextConstraints(value?.fundingIds, []));
  };

  return (
    <section
      className="oauth-consent-section"
      data-testid="consent-resource-selector"
    >
      <h2 className="oauth-consent-section-title">資源存取範圍（選填）</h2>
      <p className="oauth-consent-section-hint">
        預設不限制；若勾選「限縮為指定資源」，此代理僅能存取所選水箱或共享帳本。
      </p>

      {resources.funding_locations.length > 0 ? (
        <fieldset className="oauth-consent-resource-group">
          <legend className="oauth-consent-resource-legend">個人水箱</legend>
          <label className="oauth-consent-resource-mode">
            <input
              type="checkbox"
              className="oauth-consent-checkbox"
              data-testid="restrict-fundings-toggle"
              checked={fundingRestricted}
              onChange={(e) => toggleFundingMode(e.target.checked)}
            />
            <span>
              限縮為指定水箱（
              {fundingRestricted ? `${selectedFundings.length} 個已選` : "全部"}
              ）
            </span>
          </label>
          {fundingRestricted ? (
            <div>
              <div className="oauth-consent-resource-toolbar">
                <span className="oauth-consent-resource-count">
                  已選 {selectedFundings.length} /{" "}
                  {resources.funding_locations.length} 個
                </span>
                <div className="oauth-consent-resource-actions">
                  <button
                    type="button"
                    className="oauth-consent-mini-btn"
                    onClick={selectAllVisibleFundings}
                  >
                    全選
                  </button>
                  <button
                    type="button"
                    className="oauth-consent-mini-btn"
                    onClick={clearFundings}
                  >
                    清除
                  </button>
                </div>
              </div>

              {showFundingFilter ? (
                <input
                  type="search"
                  className="oauth-consent-filter-input"
                  value={fundingQuery}
                  onChange={(e) => setFundingQuery(e.target.value)}
                  placeholder="篩選水箱或銀行…"
                  aria-label="篩選水箱或銀行"
                />
              ) : null}

              <div className="oauth-consent-resource-list">
                {filteredFundings.length > 0 ? (
                  filteredFundings.map((loc) => {
                    const hasBank = Boolean(loc.bank_name);
                    const hasCurrency = Boolean(loc.currency);
                    return (
                      <label
                        key={loc.id}
                        className="oauth-consent-resource-item"
                      >
                        <input
                          type="checkbox"
                          className="oauth-consent-checkbox"
                          checked={selectedFundings.includes(loc.id)}
                          onChange={(e) =>
                            toggleFundingId(loc.id, e.target.checked)
                          }
                        />
                        <span className="oauth-consent-resource-name-wrap">
                          <span className="oauth-consent-resource-name">
                            {loc.name}
                          </span>
                          {hasBank ? (
                            <span className="oauth-consent-chip">
                              {loc.bank_name}
                            </span>
                          ) : null}
                          {hasCurrency ? (
                            <span className="oauth-consent-chip">
                              {loc.currency}
                            </span>
                          ) : null}
                        </span>
                      </label>
                    );
                  })
                ) : (
                  <div className="oauth-consent-empty-filter">
                    找不到符合「{fundingQuery}」的水箱
                  </div>
                )}
              </div>

              {selectedFundings.length === 0 ? (
                <div className="oauth-consent-empty-warn">
                  未選取任何水箱（此代理將無法存取任何水箱）
                </div>
              ) : null}
            </div>
          ) : null}
        </fieldset>
      ) : null}

      {resources.shared_ledgers.length > 0 ? (
        <fieldset className="oauth-consent-resource-group">
          <legend className="oauth-consent-resource-legend">共享帳本</legend>
          <label className="oauth-consent-resource-mode">
            <input
              type="checkbox"
              className="oauth-consent-checkbox"
              data-testid="restrict-ledgers-toggle"
              checked={ledgerRestricted}
              onChange={(e) => toggleLedgerMode(e.target.checked)}
            />
            <span>
              限縮為指定帳本（
              {ledgerRestricted ? `${selectedLedgers.length} 本已選` : "全部"}）
            </span>
          </label>
          {ledgerRestricted ? (
            <div>
              <div className="oauth-consent-resource-toolbar">
                <span className="oauth-consent-resource-count">
                  已選 {selectedLedgers.length} /{" "}
                  {resources.shared_ledgers.length} 本
                </span>
                <div className="oauth-consent-resource-actions">
                  <button
                    type="button"
                    className="oauth-consent-mini-btn"
                    onClick={selectAllVisibleLedgers}
                  >
                    全選
                  </button>
                  <button
                    type="button"
                    className="oauth-consent-mini-btn"
                    onClick={clearLedgers}
                  >
                    清除
                  </button>
                </div>
              </div>

              {showLedgerFilter ? (
                <input
                  type="search"
                  className="oauth-consent-filter-input"
                  value={ledgerQuery}
                  onChange={(e) => setLedgerQuery(e.target.value)}
                  placeholder="篩選共享帳本…"
                  aria-label="篩選共享帳本"
                />
              ) : null}

              <div className="oauth-consent-resource-list">
                {filteredLedgers.length > 0 ? (
                  filteredLedgers.map((ledger) => (
                    <label
                      key={ledger.id}
                      className="oauth-consent-resource-item"
                    >
                      <input
                        type="checkbox"
                        className="oauth-consent-checkbox"
                        checked={selectedLedgers.includes(ledger.id)}
                        onChange={(e) =>
                          toggleLedgerId(ledger.id, e.target.checked)
                        }
                      />
                      <span className="oauth-consent-resource-name-wrap">
                        <span className="oauth-consent-resource-name">
                          {ledger.name}
                        </span>
                      </span>
                    </label>
                  ))
                ) : (
                  <div className="oauth-consent-empty-filter">
                    找不到符合「{ledgerQuery}」的共享帳本
                  </div>
                )}
              </div>

              {selectedLedgers.length === 0 ? (
                <div className="oauth-consent-empty-warn">
                  未選取任何帳本（此代理將無法存取任何共享帳本）
                </div>
              ) : null}
            </div>
          ) : null}
        </fieldset>
      ) : null}
    </section>
  );
}

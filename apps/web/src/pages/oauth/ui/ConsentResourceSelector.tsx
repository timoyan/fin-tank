import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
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
  prev: GrantResourceConstraints | null,
  patch: Partial<GrantResourceConstraints>,
): GrantResourceConstraints | null {
  const out: GrantResourceConstraints = {};
  const fundingIds =
    patch.fundingIds !== undefined ? patch.fundingIds : prev?.fundingIds;
  const ledgerIds =
    patch.ledgerIds !== undefined ? patch.ledgerIds : prev?.ledgerIds;
  const portfolioBookIds =
    patch.portfolioBookIds !== undefined
      ? patch.portfolioBookIds
      : prev?.portfolioBookIds;
  if (fundingIds !== undefined) out.fundingIds = fundingIds;
  if (ledgerIds !== undefined) out.ledgerIds = ledgerIds;
  if (portfolioBookIds !== undefined) out.portfolioBookIds = portfolioBookIds;
  if (Object.keys(out).length === 0) return null;
  return out;
}

export function ConsentResourceSelector({
  resources,
  value,
  onChange,
}: ConsentResourceSelectorProps) {
  const { t } = useTranslation("oauth");
  const [fundingQuery, setFundingQuery] = useState("");
  const [ledgerQuery, setLedgerQuery] = useState("");
  const [portfolioBookQuery, setPortfolioBookQuery] = useState("");
  const portfolioBooks = resources.shared_portfolio_books ?? [];

  const fundingRestricted = value?.fundingIds !== undefined;
  const selectedFundings = value?.fundingIds ?? [];
  const ledgerRestricted = value?.ledgerIds !== undefined;
  const selectedLedgers = value?.ledgerIds ?? [];
  const portfolioBookRestricted = value?.portfolioBookIds !== undefined;
  const selectedPortfolioBooks = value?.portfolioBookIds ?? [];

  const showFundingFilter =
    resources.funding_locations.length > FILTER_THRESHOLD;
  const showLedgerFilter = resources.shared_ledgers.length > FILTER_THRESHOLD;
  const showPortfolioBookFilter = portfolioBooks.length > FILTER_THRESHOLD;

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

  const filteredPortfolioBooks = useMemo(() => {
    const q = portfolioBookQuery.trim().toLowerCase();
    if (!q) return portfolioBooks;
    return portfolioBooks.filter((book) => book.name.toLowerCase().includes(q));
  }, [portfolioBookQuery, portfolioBooks]);

  const hasAnyResource =
    resources.funding_locations.length > 0 ||
    resources.shared_ledgers.length > 0 ||
    portfolioBooks.length > 0;
  if (!hasAnyResource) return null;

  const toggleFundingMode = (restricted: boolean) => {
    const nextFundings = restricted ? [] : undefined;
    if (!restricted) setFundingQuery("");
    onChange(buildNextConstraints(value, { fundingIds: nextFundings }));
  };

  const toggleFundingId = (id: string, checked: boolean) => {
    const current = new Set(selectedFundings);
    if (checked) current.add(id);
    else current.delete(id);
    onChange(buildNextConstraints(value, { fundingIds: [...current] }));
  };

  const selectAllVisibleFundings = () => {
    const merged = new Set(selectedFundings);
    for (const loc of filteredFundings) {
      merged.add(loc.id);
    }
    onChange(buildNextConstraints(value, { fundingIds: [...merged] }));
  };

  const clearFundings = () => {
    onChange(buildNextConstraints(value, { fundingIds: [] }));
  };

  const toggleLedgerMode = (restricted: boolean) => {
    const nextLedgers = restricted ? [] : undefined;
    if (!restricted) setLedgerQuery("");
    onChange(buildNextConstraints(value, { ledgerIds: nextLedgers }));
  };

  const toggleLedgerId = (id: string, checked: boolean) => {
    const current = new Set(selectedLedgers);
    if (checked) current.add(id);
    else current.delete(id);
    onChange(buildNextConstraints(value, { ledgerIds: [...current] }));
  };

  const selectAllVisibleLedgers = () => {
    const merged = new Set(selectedLedgers);
    for (const ledger of filteredLedgers) {
      merged.add(ledger.id);
    }
    onChange(buildNextConstraints(value, { ledgerIds: [...merged] }));
  };

  const clearLedgers = () => {
    onChange(buildNextConstraints(value, { ledgerIds: [] }));
  };

  const togglePortfolioBookMode = (restricted: boolean) => {
    const nextBooks = restricted ? [] : undefined;
    if (!restricted) setPortfolioBookQuery("");
    onChange(buildNextConstraints(value, { portfolioBookIds: nextBooks }));
  };

  const togglePortfolioBookId = (id: string, checked: boolean) => {
    const current = new Set(selectedPortfolioBooks);
    if (checked) current.add(id);
    else current.delete(id);
    onChange(buildNextConstraints(value, { portfolioBookIds: [...current] }));
  };

  const selectAllVisiblePortfolioBooks = () => {
    const merged = new Set(selectedPortfolioBooks);
    for (const book of filteredPortfolioBooks) {
      merged.add(book.id);
    }
    onChange(buildNextConstraints(value, { portfolioBookIds: [...merged] }));
  };

  const clearPortfolioBooks = () => {
    onChange(buildNextConstraints(value, { portfolioBookIds: [] }));
  };

  return (
    <section
      className="oauth-consent-section"
      data-testid="consent-resource-selector"
    >
      <h2 className="oauth-consent-section-title">{t("resources.title")}</h2>
      <p className="oauth-consent-section-hint">{t("resources.hint")}</p>

      {resources.funding_locations.length > 0 ? (
        <fieldset className="oauth-consent-resource-group">
          <legend className="oauth-consent-resource-legend">
            {t("resources.tanksLegend")}
          </legend>
          <label className="oauth-consent-resource-mode">
            <input
              type="checkbox"
              className="oauth-consent-checkbox"
              data-testid="restrict-fundings-toggle"
              checked={fundingRestricted}
              onChange={(e) => toggleFundingMode(e.target.checked)}
            />
            <span>
              {t("resources.restrictTanks", {
                detail: fundingRestricted
                  ? t("resources.selectedCountTanks", {
                      count: selectedFundings.length,
                    })
                  : t("resources.all"),
              })}
            </span>
          </label>
          {fundingRestricted ? (
            <div>
              <div className="oauth-consent-resource-toolbar">
                <span className="oauth-consent-resource-count">
                  {t("resources.counterTanks", {
                    selected: selectedFundings.length,
                    total: resources.funding_locations.length,
                  })}
                </span>
                <div className="oauth-consent-resource-actions">
                  <button
                    type="button"
                    className="oauth-consent-mini-btn"
                    onClick={selectAllVisibleFundings}
                  >
                    {t("resources.selectAll")}
                  </button>
                  <button
                    type="button"
                    className="oauth-consent-mini-btn"
                    onClick={clearFundings}
                  >
                    {t("resources.clear")}
                  </button>
                </div>
              </div>

              {showFundingFilter ? (
                <input
                  type="search"
                  className="oauth-consent-filter-input"
                  value={fundingQuery}
                  onChange={(e) => setFundingQuery(e.target.value)}
                  placeholder={t("resources.filterTanksPlaceholder")}
                  aria-label={t("resources.filterTanksAria")}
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
                    {t("resources.noMatchingTanks", { query: fundingQuery })}
                  </div>
                )}
              </div>

              {selectedFundings.length === 0 ? (
                <div className="oauth-consent-empty-warn">
                  {t("resources.emptyTanksWarn")}
                </div>
              ) : null}
            </div>
          ) : null}
        </fieldset>
      ) : null}

      {resources.shared_ledgers.length > 0 ? (
        <fieldset className="oauth-consent-resource-group">
          <legend className="oauth-consent-resource-legend">
            {t("resources.ledgersLegend")}
          </legend>
          <label className="oauth-consent-resource-mode">
            <input
              type="checkbox"
              className="oauth-consent-checkbox"
              data-testid="restrict-ledgers-toggle"
              checked={ledgerRestricted}
              onChange={(e) => toggleLedgerMode(e.target.checked)}
            />
            <span>
              {t("resources.restrictLedgers", {
                detail: ledgerRestricted
                  ? t("resources.selectedCountLedgers", {
                      count: selectedLedgers.length,
                    })
                  : t("resources.all"),
              })}
            </span>
          </label>
          {ledgerRestricted ? (
            <div>
              <div className="oauth-consent-resource-toolbar">
                <span className="oauth-consent-resource-count">
                  {t("resources.counterLedgers", {
                    selected: selectedLedgers.length,
                    total: resources.shared_ledgers.length,
                  })}
                </span>
                <div className="oauth-consent-resource-actions">
                  <button
                    type="button"
                    className="oauth-consent-mini-btn"
                    onClick={selectAllVisibleLedgers}
                  >
                    {t("resources.selectAll")}
                  </button>
                  <button
                    type="button"
                    className="oauth-consent-mini-btn"
                    onClick={clearLedgers}
                  >
                    {t("resources.clear")}
                  </button>
                </div>
              </div>

              {showLedgerFilter ? (
                <input
                  type="search"
                  className="oauth-consent-filter-input"
                  value={ledgerQuery}
                  onChange={(e) => setLedgerQuery(e.target.value)}
                  placeholder={t("resources.filterLedgersPlaceholder")}
                  aria-label={t("resources.filterLedgersAria")}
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
                    {t("resources.noMatchingLedgers", { query: ledgerQuery })}
                  </div>
                )}
              </div>

              {selectedLedgers.length === 0 ? (
                <div className="oauth-consent-empty-warn">
                  {t("resources.emptyLedgersWarn")}
                </div>
              ) : null}
            </div>
          ) : null}
        </fieldset>
      ) : null}

      {portfolioBooks.length > 0 ? (
        <fieldset className="oauth-consent-resource-group">
          <legend className="oauth-consent-resource-legend">
            {t("resources.portfolioBooksLegend")}
          </legend>
          <label className="oauth-consent-resource-mode">
            <input
              type="checkbox"
              className="oauth-consent-checkbox"
              data-testid="restrict-portfolio-books-toggle"
              checked={portfolioBookRestricted}
              onChange={(e) => togglePortfolioBookMode(e.target.checked)}
            />
            <span>
              {t("resources.restrictPortfolioBooks", {
                detail: portfolioBookRestricted
                  ? t("resources.selectedCountPortfolioBooks", {
                      count: selectedPortfolioBooks.length,
                    })
                  : t("resources.all"),
              })}
            </span>
          </label>
          {portfolioBookRestricted ? (
            <div>
              <div className="oauth-consent-resource-toolbar">
                <span className="oauth-consent-resource-count">
                  {t("resources.counterPortfolioBooks", {
                    selected: selectedPortfolioBooks.length,
                    total: portfolioBooks.length,
                  })}
                </span>
                <div className="oauth-consent-resource-actions">
                  <button
                    type="button"
                    className="oauth-consent-mini-btn"
                    onClick={selectAllVisiblePortfolioBooks}
                  >
                    {t("resources.selectAll")}
                  </button>
                  <button
                    type="button"
                    className="oauth-consent-mini-btn"
                    onClick={clearPortfolioBooks}
                  >
                    {t("resources.clear")}
                  </button>
                </div>
              </div>

              {showPortfolioBookFilter ? (
                <input
                  type="search"
                  className="oauth-consent-filter-input"
                  value={portfolioBookQuery}
                  onChange={(e) => setPortfolioBookQuery(e.target.value)}
                  placeholder={t("resources.filterPortfolioBooksPlaceholder")}
                  aria-label={t("resources.filterPortfolioBooksAria")}
                />
              ) : null}

              <div className="oauth-consent-resource-list">
                {filteredPortfolioBooks.length > 0 ? (
                  filteredPortfolioBooks.map((book) => (
                    <label
                      key={book.id}
                      className="oauth-consent-resource-item"
                    >
                      <input
                        type="checkbox"
                        className="oauth-consent-checkbox"
                        checked={selectedPortfolioBooks.includes(book.id)}
                        onChange={(e) =>
                          togglePortfolioBookId(book.id, e.target.checked)
                        }
                      />
                      <span className="oauth-consent-resource-name-wrap">
                        <span className="oauth-consent-resource-name">
                          {book.name}
                        </span>
                      </span>
                    </label>
                  ))
                ) : (
                  <div className="oauth-consent-empty-filter">
                    {t("resources.noMatchingPortfolioBooks", {
                      query: portfolioBookQuery,
                    })}
                  </div>
                )}
              </div>

              {selectedPortfolioBooks.length === 0 ? (
                <div className="oauth-consent-empty-warn">
                  {t("resources.emptyPortfolioBooksWarn")}
                </div>
              ) : null}
            </div>
          ) : null}
        </fieldset>
      ) : null}
    </section>
  );
}

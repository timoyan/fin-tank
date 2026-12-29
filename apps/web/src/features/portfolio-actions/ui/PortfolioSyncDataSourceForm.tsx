import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type FundSearchItem, searchOfficialFunds } from "@/shared/api/fundNav";
import {
  isValidTwStockCode,
  isValidUsStockCode,
  normalizeTwStockCode,
  normalizeUsStockCode,
} from "@/shared/model/finance/fundNavSource";
import {
  defaultDataSourceProviderForInstrument,
  isFundPriceProvider,
  type PriceDataSourceProvider,
} from "@/shared/model/finance/fundNavSync";
import { formatInstrumentLabel } from "@/shared/model/finance/portfolio";
import type { Instrument } from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { Field } from "./PersonalPortfolioField";
import { btnGhost, btnPrimary, inputStyle } from "./personalPortfolioStyles";

export interface PortfolioSyncDataSourceFormProps {
  activeInstrument: Instrument;
  syncMessage: string | null;
  dataSourceError: string | null;
  syncCooldown: boolean;
  instrumentHidden: boolean;
  onSubmit: (values: {
    provider: PriceDataSourceProvider;
    code: string;
  }) => void;
  onUnlink: () => void;
  onSyncNow: () => void;
  onCancel: () => void;
}

type SearchState = {
  query: string;
  loading: boolean;
  error: string | null;
  results: FundSearchItem[];
  searched: boolean;
};

const INITIAL_SEARCH_STATE: SearchState = {
  query: "",
  loading: false,
  error: null,
  results: [],
  searched: false,
};

export function PortfolioSyncDataSourceForm({
  activeInstrument,
  syncMessage,
  dataSourceError,
  syncCooldown,
  instrumentHidden,
  onSubmit,
  onUnlink,
  onSyncNow,
  onCancel,
}: PortfolioSyncDataSourceFormProps) {
  const { t } = useTranslation("portfolio");
  const isLinked = !!activeInstrument.data_source_provider;
  const initialProvider: PriceDataSourceProvider =
    (activeInstrument.data_source_provider as PriceDataSourceProvider | null) ||
    defaultDataSourceProviderForInstrument(activeInstrument) ||
    "sitca_fund";

  const [selectedProvider, setSelectedProvider] =
    useState<PriceDataSourceProvider>(initialProvider);
  const provider = isLinked
    ? ((activeInstrument.data_source_provider ||
        initialProvider) as PriceDataSourceProvider)
    : selectedProvider;
  const isTwStock = provider === "tw_stock";
  const isUsStock = provider === "us_stock";
  const isStock = isTwStock || isUsStock;
  const isFund = isFundPriceProvider(provider);

  const [dataSourceCode, setDataSourceCode] = useState(() => {
    if (
      !isLinked &&
      initialProvider === "tw_stock" &&
      isValidTwStockCode(activeInstrument.symbol || "")
    ) {
      return normalizeTwStockCode(activeInstrument.symbol || "");
    }
    if (
      !isLinked &&
      initialProvider === "us_stock" &&
      isValidUsStockCode(activeInstrument.symbol || "")
    ) {
      return normalizeUsStockCode(activeInstrument.symbol || "");
    }
    return "";
  });

  const [searchState, setSearchState] =
    useState<SearchState>(INITIAL_SEARCH_STATE);
  const searchSeqRef = useRef(0);

  const handleProviderChange = (next: string) => {
    if (next !== "sitca_fund" && next !== "tdcc_fund") return;
    searchSeqRef.current += 1;
    setSelectedProvider(next);
    setDataSourceCode("");
    setSearchState(INITIAL_SEARCH_STATE);
  };

  const handleSearch = async () => {
    if (!isFundPriceProvider(provider) || searchState.loading) return;
    const q = searchState.query.trim();
    if (!q) {
      setSearchState((prev) => ({
        ...prev,
        error: t("validation.searchKeywordRequired"),
        results: [],
        searched: false,
      }));
      return;
    }
    searchSeqRef.current += 1;
    const seq = searchSeqRef.current;
    setSearchState((prev) => ({
      ...prev,
      loading: true,
      error: null,
      results: [],
      searched: false,
    }));
    const currencyFilter =
      activeInstrument.currency === "USD"
        ? "USD"
        : activeInstrument.currency === "TWD"
          ? "TWD"
          : undefined;
    const res = await searchOfficialFunds(provider, q, currencyFilter);
    if (seq !== searchSeqRef.current) return;
    if (!res.ok) {
      setSearchState((prev) => ({
        ...prev,
        loading: false,
        error: res.error,
        results: [],
        searched: true,
      }));
      return;
    }
    setSearchState((prev) => ({
      ...prev,
      loading: false,
      error: null,
      results: res.results,
      searched: true,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({ provider, code: dataSourceCode });
  };

  const readonlyFieldStyle = {
    ...inputStyle,
    opacity: 0.7,
    cursor: "default",
    background: "var(--ft-glass-bg)",
  } as const;

  const providerOptions = isUsStock
    ? [{ value: "us_stock", label: t("providers.us_stock") }]
    : isTwStock
      ? [{ value: "tw_stock", label: t("providers.tw_stock") }]
      : [
          {
            value: "sitca_fund",
            label: t("providers.sitca_fund"),
          },
          {
            value: "tdcc_fund",
            label: t("providers.tdcc_fund"),
          },
        ];

  return (
    <form
      onSubmit={handleSubmit}
      className="glass-panel"
      style={{
        padding: "1.25rem",
        maxWidth: 400,
        width: "100%",
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      <h3
        style={{ margin: 0, color: "var(--ft-accent-pale)", fontSize: "1rem" }}
      >
        {t("dialogs.dataSourceTitle")}
      </h3>

      <p
        style={{
          margin: 0,
          fontSize: "0.85rem",
          color: "var(--ft-text-dim)",
        }}
      >
        {formatInstrumentLabel(activeInstrument)}
      </p>
      <Field label={t("dialogs.dataSourceTitle")}>
        <AppSelect
          value={provider}
          disabled={isLinked || isStock}
          onChange={isLinked || isStock ? () => {} : handleProviderChange}
          options={providerOptions}
        />
      </Field>

      {!isLinked && isFund ? (
        <Field label={t("forms.searchFundLabel")}>
          <div style={{ display: "flex", gap: 6 }}>
            <input
              value={searchState.query}
              onChange={(e) =>
                setSearchState((prev) => ({
                  ...prev,
                  query: e.target.value,
                  error: null,
                }))
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleSearch();
                }
              }}
              placeholder={
                provider === "tdcc_fund"
                  ? t("forms.searchFundPlaceholderTdcc")
                  : t("forms.searchFundPlaceholderSitca")
              }
              style={{ ...inputStyle, flex: 1, minWidth: 0 }}
            />
            <button
              type="button"
              style={{ ...btnGhost, whiteSpace: "nowrap" }}
              disabled={searchState.loading}
              onClick={() => void handleSearch()}
            >
              {searchState.loading
                ? t("actions.searching")
                : t("actions.search")}
            </button>
          </div>
          {searchState.error ? (
            <p
              role="alert"
              style={{
                margin: "4px 0 0",
                fontSize: "0.72rem",
                color: "var(--ft-danger-text)",
              }}
            >
              {searchState.error}
            </p>
          ) : null}
          {searchState.results.length > 0 ? (
            <ul
              aria-label={t("forms.searchResultsAria")}
              style={{
                margin: "6px 0 0",
                padding: 0,
                listStyle: "none",
                maxHeight: 168,
                overflowY: "auto",
                border: "1px solid var(--ft-border)",
                borderRadius: 6,
                background: "var(--ft-glass-bg)",
                display: "flex",
                flexDirection: "column",
              }}
            >
              {searchState.results.map((item) => (
                <li key={`${item.code}-${item.currency}`}>
                  <button
                    type="button"
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "6px 8px",
                      border: "none",
                      borderBottom: "1px solid var(--ft-border)",
                      background: "transparent",
                      color: "var(--ft-text)",
                      cursor: "pointer",
                      fontSize: "0.75rem",
                      lineHeight: 1.35,
                    }}
                    onClick={() => {
                      setDataSourceCode(item.code);
                      setSearchState((prev) => ({
                        ...prev,
                        results: [],
                        error: null,
                      }));
                    }}
                  >
                    <div style={{ fontWeight: 600 }}>{item.name}</div>
                    <div
                      style={{
                        fontSize: "0.7rem",
                        color: "var(--ft-text-dim)",
                      }}
                    >
                      {item.code} · {item.currency} · {item.price}（
                      {item.asOfDate}）
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          ) : searchState.searched && !searchState.error ? (
            <p
              style={{
                margin: "4px 0 0",
                fontSize: "0.72rem",
                color: "var(--ft-text-muted)",
              }}
            >
              {t("forms.searchEmpty", { currency: activeInstrument.currency })}
            </p>
          ) : null}
        </Field>
      ) : null}

      <Field
        label={
          isUsStock
            ? t("forms.codeLabelUs")
            : isTwStock
              ? t("forms.codeLabelTw")
              : provider === "tdcc_fund"
                ? t("forms.codeLabelTdcc")
                : t("forms.codeLabelSitca")
        }
      >
        {isLinked ? (
          <input
            value={activeInstrument.data_source_code || ""}
            readOnly
            style={readonlyFieldStyle}
          />
        ) : (
          <input
            value={dataSourceCode}
            onChange={(e) => setDataSourceCode(e.target.value)}
            placeholder={
              isUsStock
                ? t("forms.codePlaceholderUs")
                : isTwStock
                  ? t("forms.codePlaceholderTw")
                  : provider === "tdcc_fund"
                    ? t("forms.codePlaceholderTdcc")
                    : t("forms.codePlaceholderSitca")
            }
            required
            style={inputStyle}
          />
        )}
      </Field>
      <p
        style={{
          margin: 0,
          fontSize: "0.7rem",
          color: "var(--ft-text-muted)",
        }}
      >
        {t("forms.dataSourceHint")}
      </p>
      {activeInstrument.data_source_provider ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.75rem",
            color: activeInstrument.last_synced_nav_date
              ? "var(--ft-accent)"
              : "var(--ft-warning-text)",
          }}
        >
          {activeInstrument.last_synced_nav_date
            ? t("metrics.syncedLine", {
                date: activeInstrument.last_synced_nav_date,
                provider: t(
                  `providers.${activeInstrument.data_source_provider}`,
                ),
              })
            : t("metrics.linkedNotSynced")}
        </p>
      ) : null}
      {syncMessage ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.75rem",
            color: "var(--ft-success)",
          }}
        >
          {syncMessage}
        </p>
      ) : null}
      {instrumentHidden ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.75rem",
            color: "var(--ft-text-dim)",
          }}
        >
          {isStock ? t("sync.hiddenNoSyncStock") : t("sync.hiddenNoSyncFund")}
        </p>
      ) : null}
      {dataSourceError ? (
        <p
          role="alert"
          style={{
            margin: 0,
            fontSize: "0.75rem",
            color: "var(--ft-danger-text)",
          }}
        >
          {dataSourceError}
        </p>
      ) : null}

      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <button type="button" style={btnGhost} onClick={onCancel}>
          {t("actions.cancel")}
        </button>
        {activeInstrument.data_source_provider ? (
          <>
            <button type="button" style={btnGhost} onClick={onUnlink}>
              {t("actions.unlink")}
            </button>
            <button
              type="button"
              style={btnGhost}
              disabled={syncCooldown || instrumentHidden}
              onClick={onSyncNow}
            >
              {syncCooldown ? t("actions.tryLater") : t("actions.syncNow")}
            </button>
          </>
        ) : null}
        {!isLinked && (
          <button type="submit" style={btnPrimary}>
            {t("actions.save")}
          </button>
        )}
      </div>
    </form>
  );
}

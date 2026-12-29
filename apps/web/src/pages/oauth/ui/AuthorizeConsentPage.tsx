import {
  startTransition,
  useActionState,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { errorMessage } from "@/shared/lib/errorMessage";
import { useApp } from "@/shared/model/appContext";
import {
  fetchOAuthClientPublic,
  type GrantResourceConstraints,
  type OAuthClientInfo,
  submitOAuthConsent,
} from "@/shared/oauth/oauthApi";
import { stashOAuthAuthorizeReturn } from "@/shared/oauth/oauthSession";
import {
  SCOPE_FINANCE_CATEGORIES_CREATE,
  SCOPE_FINANCE_LEDGER_EXPENSES_CREATE,
  SCOPE_FINANCE_LEDGERS_READ,
  SCOPE_FINANCE_READ,
  SCOPE_FINANCE_TX_CREATE,
} from "@/shared/oauth/scopes";
import { ConsentResourceSelector } from "./ConsentResourceSelector";

type ScopeToggleKey =
  "txCreate" | "categoriesCreate" | "ledgersRead" | "ledgerExpenses";

const EMPTY_TOGGLES: Record<ScopeToggleKey, boolean> = {
  txCreate: false,
  categoriesCreate: false,
  ledgersRead: false,
  ledgerExpenses: false,
};

function ScopeBadge({ granted }: { granted: boolean }) {
  return (
    <span
      className={
        granted
          ? "oauth-consent-badge oauth-consent-badge--granted"
          : "oauth-consent-badge oauth-consent-badge--new"
      }
    >
      {granted ? "已授權" : "新請求"}
    </span>
  );
}

export default function AuthorizeConsentPage() {
  const { user } = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [clientInfo, setClientInfo] = useState<OAuthClientInfo | null>(null);
  const [toggles, setToggles] =
    useState<Record<ScopeToggleKey, boolean>>(EMPTY_TOGGLES);
  const [resourceConstraints, setResourceConstraints] =
    useState<GrantResourceConstraints | null>(null);

  const clientId = params.get("client_id") || "";
  const redirectUri = params.get("redirect_uri") || "";
  const scope = params.get("scope") || SCOPE_FINANCE_READ;
  const state = params.get("state") || "";
  const codeChallenge = params.get("code_challenge") || "";
  const codeChallengeMethod = params.get("code_challenge_method") || "S256";
  const resource = params.get("resource") || "";

  const requestedScopes = useMemo(() => new Set(scope.split(/\s+/)), [scope]);
  const requestedWrite = requestedScopes.has(SCOPE_FINANCE_TX_CREATE);
  const requestedCategoriesCreate = requestedScopes.has(
    SCOPE_FINANCE_CATEGORIES_CREATE,
  );
  const requestedLedgersRead = requestedScopes.has(SCOPE_FINANCE_LEDGERS_READ);
  const requestedLedgerExpenses = requestedScopes.has(
    SCOPE_FINANCE_LEDGER_EXPENSES_CREATE,
  );

  const existingGrant = clientInfo?.existing_grant ?? null;
  const existingScopes = useMemo(
    () => new Set(existingGrant?.scopes ?? []),
    [existingGrant],
  );

  const availableResources = clientInfo?.available_resources;
  const hasSelectableResources = Boolean(
    availableResources &&
      (availableResources.funding_locations.length > 0 ||
        availableResources.shared_ledgers.length > 0),
  );

  const redirectHost = useMemo(() => {
    try {
      return new URL(redirectUri).host;
    } catch {
      return redirectUri || "（無效 redirect）";
    }
  }, [redirectUri]);

  useEffect(() => {
    if (!user) {
      stashOAuthAuthorizeReturn();
      navigate("/", { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    if (!clientId || !redirectUri || !codeChallenge || !user) return;
    let active = true;
    void (async () => {
      const info = await fetchOAuthClientPublic(clientId);
      if (!active) return;
      setClientInfo(info);
      setResourceConstraints(
        info?.existing_grant?.resource_constraints ?? null,
      );
    })();
    return () => {
      active = false;
    };
  }, [clientId, redirectUri, codeChallenge, user]);

  useEffect(() => {
    if (!clientId) return;
    setToggles(EMPTY_TOGGLES);
  }, [clientId]);

  const setToggle = (key: ScopeToggleKey, value: boolean) => {
    setToggles((prev) => ({ ...prev, [key]: value }));
  };

  const selectedScopeCount =
    1 +
    (requestedWrite && toggles.txCreate ? 1 : 0) +
    (requestedCategoriesCreate && toggles.categoriesCreate ? 1 : 0) +
    (requestedLedgersRead && toggles.ledgersRead ? 1 : 0) +
    (requestedLedgerExpenses && toggles.ledgerExpenses ? 1 : 0);

  const summaryParts = [`已選 ${selectedScopeCount} 項權限`];
  if (resourceConstraints?.fundingIds !== undefined) {
    summaryParts.push(`限縮 ${resourceConstraints.fundingIds.length} 個水箱`);
  } else if (
    availableResources &&
    availableResources.funding_locations.length > 0
  ) {
    summaryParts.push("不限水箱");
  }
  if (resourceConstraints?.ledgerIds !== undefined) {
    summaryParts.push(`限縮 ${resourceConstraints.ledgerIds.length} 本帳本`);
  }

  const [error, submitAction, isPending] = useActionState(
    async (_prevError: string | null, approve: boolean) => {
      try {
        const scopes = [SCOPE_FINANCE_READ];
        if (approve && toggles.txCreate && requestedWrite) {
          scopes.push(SCOPE_FINANCE_TX_CREATE);
        }
        if (approve && toggles.categoriesCreate && requestedCategoriesCreate) {
          scopes.push(SCOPE_FINANCE_CATEGORIES_CREATE);
        }
        if (approve && toggles.ledgersRead && requestedLedgersRead) {
          scopes.push(SCOPE_FINANCE_LEDGERS_READ);
        }
        if (approve && toggles.ledgerExpenses && requestedLedgerExpenses) {
          scopes.push(SCOPE_FINANCE_LEDGER_EXPENSES_CREATE);
        }
        const res = await submitOAuthConsent({
          client_id: clientId,
          redirect_uri: redirectUri,
          scope: scopes.join(" "),
          state,
          code_challenge: codeChallenge,
          code_challenge_method: codeChallengeMethod,
          resource: resource || undefined,
          approve,
          ...(approve ? { resource_constraints: resourceConstraints } : {}),
        });
        if (res.redirect_to) {
          window.location.assign(res.redirect_to);
          return null;
        }
        return "未取得 redirect";
      } catch (err) {
        return errorMessage(err, "授權失敗");
      }
    },
    null,
  );

  if (!user) {
    return (
      <div className="oauth-consent-viewport">
        <div className="oauth-consent-sheet">
          <div className="oauth-consent-header">
            <div className="oauth-consent-brand-row">
              <span className="oauth-consent-wordmark">Fin Tank</span>
            </div>
            <h1 className="oauth-consent-title">授權代理存取</h1>
          </div>
          <div className="oauth-consent-state-body">
            <p className="oauth-consent-subtitle">請先登入以授權代理…</p>
            <Link to="/" className="oauth-consent-link">
              前往登入
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!clientId || !redirectUri || !codeChallenge) {
    return (
      <div className="oauth-consent-viewport">
        <div className="oauth-consent-sheet">
          <div className="oauth-consent-header">
            <div className="oauth-consent-brand-row">
              <span className="oauth-consent-wordmark">Fin Tank</span>
            </div>
            <h1 className="oauth-consent-title">無法授權</h1>
          </div>
          <div className="oauth-consent-state-body">
            <p className="oauth-consent-subtitle">
              缺少 client_id、redirect_uri 或 code_challenge。
            </p>
          </div>
        </div>
      </div>
    );
  }

  const clientName = clientInfo?.name || clientId;

  return (
    <div className="oauth-consent-viewport">
      <title>授權代理存取 - Fin Tank</title>
      <meta name="robots" content="noindex" />

      <main
        className={
          hasSelectableResources
            ? "oauth-consent-sheet oauth-consent-sheet--split"
            : "oauth-consent-sheet"
        }
      >
        <header className="oauth-consent-header">
          <div className="oauth-consent-brand-row">
            <span className="oauth-consent-wordmark">Fin Tank</span>
            <span className="oauth-consent-account">{user.email}</span>
          </div>
          <h1 className="oauth-consent-title">授權代理存取</h1>
          <p className="oauth-consent-subtitle">
            帳號 <strong>{user.email}</strong> 即將授權下列應用程式存取
            fin-tank。
          </p>

          <div className="oauth-consent-meta-strip">
            <div className="oauth-consent-meta-item">
              <span className="oauth-consent-meta-label">應用程式</span>
              <span className="oauth-consent-meta-value">{clientName}</span>
            </div>
            <div className="oauth-consent-meta-item">
              <span className="oauth-consent-meta-label">回呼主機</span>
              <span className="oauth-consent-meta-value">{redirectHost}</span>
            </div>
          </div>
        </header>

        {existingGrant ? (
          <div className="oauth-consent-banner" data-testid="reconsent-banner">
            此應用程式已有有效授權。同意後會保留既有權限並合併新勾選的權限；資源限縮將套用下方最新設定。拒絕則維持既有授權不變。
          </div>
        ) : null}

        <div
          className={
            hasSelectableResources
              ? "oauth-consent-body oauth-consent-body--split"
              : "oauth-consent-body"
          }
        >
          <section className="oauth-consent-section">
            <h2 className="oauth-consent-section-title">請求權限</h2>
            <p className="oauth-consent-section-hint">
              預設僅開啟唯讀權限，其他寫入與共享帳本權限需由您手動勾選。
            </p>

            <div className="oauth-consent-scope-list">
              <label className="oauth-consent-scope-row oauth-consent-scope-row--locked">
                <input
                  type="checkbox"
                  className="oauth-consent-checkbox"
                  checked
                  disabled
                  readOnly
                />
                <span className="oauth-consent-scope-content">
                  <span className="oauth-consent-scope-main">
                    <span>讀取財務資料（finance:read）— 預設開啟</span>
                    <span className="oauth-consent-badge oauth-consent-badge--required">
                      必選
                    </span>
                    {existingGrant ? (
                      <ScopeBadge
                        granted={existingScopes.has(SCOPE_FINANCE_READ)}
                      />
                    ) : null}
                  </span>
                  <span className="oauth-consent-scope-code" aria-hidden="true">
                    {SCOPE_FINANCE_READ}
                  </span>
                </span>
              </label>

              {requestedWrite ? (
                <label className="oauth-consent-scope-row">
                  <input
                    type="checkbox"
                    className="oauth-consent-checkbox"
                    checked={toggles.txCreate}
                    onChange={(e) => setToggle("txCreate", e.target.checked)}
                  />
                  <span className="oauth-consent-scope-content">
                    <span className="oauth-consent-scope-main">
                      <span>
                        建立個人收支／轉帳（finance:transactions:create）
                      </span>
                      {existingGrant ? (
                        <ScopeBadge
                          granted={existingScopes.has(SCOPE_FINANCE_TX_CREATE)}
                        />
                      ) : null}
                    </span>
                    <span
                      className="oauth-consent-scope-code"
                      aria-hidden="true"
                    >
                      {SCOPE_FINANCE_TX_CREATE}
                    </span>
                  </span>
                </label>
              ) : null}

              {requestedCategoriesCreate ? (
                <label className="oauth-consent-scope-row">
                  <input
                    type="checkbox"
                    className="oauth-consent-checkbox"
                    checked={toggles.categoriesCreate}
                    onChange={(e) =>
                      setToggle("categoriesCreate", e.target.checked)
                    }
                  />
                  <span className="oauth-consent-scope-content">
                    <span className="oauth-consent-scope-main">
                      <span>
                        建立個人科目與群組（finance:categories:create）
                      </span>
                      {existingGrant ? (
                        <ScopeBadge
                          granted={existingScopes.has(
                            SCOPE_FINANCE_CATEGORIES_CREATE,
                          )}
                        />
                      ) : null}
                    </span>
                    <span
                      className="oauth-consent-scope-code"
                      aria-hidden="true"
                    >
                      {SCOPE_FINANCE_CATEGORIES_CREATE}
                    </span>
                  </span>
                </label>
              ) : null}

              {requestedLedgersRead ? (
                <label className="oauth-consent-scope-row">
                  <input
                    type="checkbox"
                    className="oauth-consent-checkbox"
                    checked={toggles.ledgersRead}
                    onChange={(e) => setToggle("ledgersRead", e.target.checked)}
                  />
                  <span className="oauth-consent-scope-content">
                    <span className="oauth-consent-scope-main">
                      <span>讀取我參與的共享帳本</span>
                      {existingGrant ? (
                        <ScopeBadge
                          granted={existingScopes.has(
                            SCOPE_FINANCE_LEDGERS_READ,
                          )}
                        />
                      ) : null}
                    </span>
                    <span
                      className="oauth-consent-scope-code"
                      aria-hidden="true"
                    >
                      {SCOPE_FINANCE_LEDGERS_READ}
                    </span>
                  </span>
                </label>
              ) : null}

              {requestedLedgerExpenses ? (
                <label className="oauth-consent-scope-row">
                  <input
                    type="checkbox"
                    className="oauth-consent-checkbox"
                    checked={toggles.ledgerExpenses}
                    onChange={(e) =>
                      setToggle("ledgerExpenses", e.target.checked)
                    }
                  />
                  <span className="oauth-consent-scope-content">
                    <span className="oauth-consent-scope-main">
                      <span>在我有權限的共享帳本新增一筆</span>
                      {existingGrant ? (
                        <ScopeBadge
                          granted={existingScopes.has(
                            SCOPE_FINANCE_LEDGER_EXPENSES_CREATE,
                          )}
                        />
                      ) : null}
                    </span>
                    <span
                      className="oauth-consent-scope-code"
                      aria-hidden="true"
                    >
                      {SCOPE_FINANCE_LEDGER_EXPENSES_CREATE}
                    </span>
                  </span>
                </label>
              ) : null}
            </div>
          </section>

          {availableResources && hasSelectableResources ? (
            <ConsentResourceSelector
              resources={availableResources}
              value={resourceConstraints}
              onChange={setResourceConstraints}
            />
          ) : null}
        </div>

        <footer className="oauth-consent-footer">
          {error ? (
            <p className="oauth-consent-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="oauth-consent-footer-row">
            <span className="oauth-consent-summary">
              {summaryParts.join(" · ")}
            </span>
            <div className="oauth-consent-actions">
              <button
                type="button"
                className="oauth-consent-btn-secondary"
                disabled={isPending}
                onClick={() => {
                  startTransition(() => {
                    submitAction(false);
                  });
                }}
              >
                拒絕
              </button>
              <button
                type="button"
                className="oauth-consent-btn-primary"
                disabled={isPending}
                onClick={() => {
                  startTransition(() => {
                    submitAction(true);
                  });
                }}
              >
                {isPending ? "處理中…" : "同意"}
              </button>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}

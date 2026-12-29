import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { resolveApiErrorMessage } from "@/shared/api/apiErrorCode";
import { notifySessionExpired } from "@/shared/auth/sessionEvents";
import { getActiveLocale, i18n } from "@/shared/i18n";
import { utcInstantToLocalYmd } from "@/shared/model/finance/scheduleTime";
import AppSelect from "@/shared/ui/AppSelect";
import { DateField } from "@/shared/ui/DateField";
import type { ChatDraftCardModel } from "./chatHelpers";

const FIELD_LABEL: Record<string, string> = {
  date: "日期",
  amount: "金額",
  principal: "還本",
  cash_flow: "類型",
  tank_name: "水箱",
  dest_tank_name: "轉入水箱",
  category_name: "科目",
  realized_category_name: "已實現損益科目",
  description: "說明",
  instrument_name: "標的",
  quantity: "數量",
  reinvest_quantity: "再投資股數",
  fee: "手續費",
  ledger_name: "帳本",
  book_name: "投資簿",
  loan_name: "貸款",
  bank_name: "銀行",
  bill_year_month: "帳單月份",
  capital_kind: "資本類型",
};

export const MISSING_LABEL: Record<string, string> = {
  amount: "金額",
  tank: "水箱",
  category: "科目",
  instrument: "標的",
  quantity: "數量",
  reinvest_quantity: "再投資股數",
  source: "轉出水箱",
  dest: "轉入水箱",
  ledger: "帳本",
  book: "投資簿",
  loan: "貸款",
  bank: "銀行",
  unsupported: "不支援的事件",
  realized_category: "已實現損益科目",
  capital_kind: "資本類型",
};

function getCapitalKindOptions(t: (key: string) => string) {
  return [
    { value: "contribute", label: t("draft.capitalKinds.contribute") },
    { value: "withdraw", label: t("draft.capitalKinds.withdraw") },
    { value: "pnl", label: t("draft.capitalKinds.pnl") },
  ];
}

function getCashFlowOptions(t: (key: string) => string) {
  return [
    { value: "expense", label: t("draft.cashFlows.expense") },
    { value: "income", label: t("draft.cashFlows.income") },
  ];
}

const CHOICE_NAME_KEY: Record<string, string> = {
  tank: "tank_name",
  source: "tank_name",
  dest: "dest_tank_name",
  category: "category_name",
  realized_category: "realized_category_name",
  instrument: "instrument_name",
  ledger: "ledger_name",
  book: "book_name",
  loan: "loan_name",
  bank: "bank_name",
};

const SUMMARY_SKIP = new Set([
  "date",
  "amount",
  "principal",
  "description",
  "quantity",
  "reinvest_quantity",
  "cash_flow",
  "capital_kind",
  "tank_name",
  "dest_tank_name",
  "category_name",
  "realized_category_name",
  "instrument_name",
  "ledger_name",
  "book_name",
  "loan_name",
  "bank_name",
]);

function choiceLabelsForKind(kind: string): string[] {
  if (kind === "personal_cash") return ["tank", "category"];
  if (kind === "personal_transfer") return ["source", "dest"];
  if (kind === "bank_bill_pay") return ["bank", "tank"];
  if (kind === "personal_invest_sell") {
    return ["instrument", "tank", "realized_category"];
  }
  if (
    kind === "personal_invest_buy" ||
    kind === "personal_dividend_cash" ||
    kind === "personal_dividend_drip"
  ) {
    return ["instrument", "tank"];
  }
  if (kind === "ledger_expense" || kind === "ledger_income") {
    return ["ledger", "category"];
  }
  if (kind === "portfolio_capital") return ["book"];
  if (kind === "loan_payoff") return ["loan"];
  return [];
}

function tankIdKey(kind: string): string {
  if (
    kind.startsWith("personal_invest") ||
    kind.startsWith("personal_dividend")
  ) {
    return "cash_funding_id";
  }
  if (kind === "bank_bill_pay") return "debit_funding_id";
  return "source_funding_id";
}

function choiceIdKey(kind: string, label: string): string {
  if (label === "tank") return tankIdKey(kind);
  if (label === "category") return "category_id";
  if (label === "realized_category") return "realized_category_id";
  if (label === "instrument") return "instrument_id";
  if (label === "ledger") return "ledger_id";
  if (label === "book") return "book_id";
  if (label === "loan") return "loan_id";
  if (label === "bank") return "bank_id";
  if (label === "source") return "source_funding_id";
  return "dest_funding_id";
}

function todayTaipeiYmd(): string {
  return utcInstantToLocalYmd(Date.now(), "Asia/Taipei");
}

function draftDateValue(fields: Record<string, unknown>): string {
  const raw = String(fields.date ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : todayTaipeiYmd();
}

const FIELD_GAP = "var(--ft-space-2)";
const LABEL_MIN_W = "calc(var(--ft-space-7) * 4 + var(--ft-space-3))";

function amountValue(fields: Record<string, unknown>): string {
  const raw = fields.amount ?? fields.principal ?? "";
  return raw === "" || raw == null ? "" : String(raw);
}

function draftsEqual(a: ChatDraftCardModel, b: ChatDraftCardModel): boolean {
  return (
    a.id === b.id &&
    a.kind === b.kind &&
    a.status === b.status &&
    a.expires_at === b.expires_at &&
    JSON.stringify(a.fields) === JSON.stringify(b.fields) &&
    JSON.stringify(a.missing) === JSON.stringify(b.missing) &&
    JSON.stringify(a.choices) === JSON.stringify(b.choices)
  );
}

async function readJsonBody<T>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function ChatDraftCardInner({
  draft,
  dock,
  onUpdated,
  onSettled,
}: {
  draft: ChatDraftCardModel;
  dock: "desk" | "phone";
  onUpdated: (next: ChatDraftCardModel) => void;
  onSettled: (info: {
    status: "confirmed" | "cancelled";
    viewPath?: string;
  }) => void;
}) {
  const { t } = useTranslation("chat");
  const [busy, setBusy] = useState(false);
  const [patching, setPatching] = useState(false);
  const [error, setError] = useState("");
  const [local, setLocal] = useState(draft);
  const [dateValue, setDateValue] = useState(() =>
    draftDateValue(draft.fields),
  );
  const [descriptionValue, setDescriptionValue] = useState(
    String(draft.fields.description ?? ""),
  );
  const [amountField, setAmountField] = useState(() =>
    amountValue(draft.fields),
  );
  const [quantityValue, setQuantityValue] = useState(
    String(draft.fields.quantity ?? ""),
  );
  const [reinvestValue, setReinvestValue] = useState(
    String(draft.fields.reinvest_quantity ?? ""),
  );
  const inFlightRef = useRef<Promise<void> | null>(null);
  const inFlightKeysRef = useRef<Set<string>>(new Set());
  const queuedFieldsRef = useRef<Record<string, unknown>>({});
  const mountedRef = useRef(true);
  const settledRef = useRef(false);
  const cancellingRef = useRef(false);
  const lastPatchFailedRef = useRef(false);
  const committedRef = useRef(draft);
  const localRef = useRef(local);
  localRef.current = local;
  const dirtyRef = useRef({
    date: false,
    description: false,
    amount: false,
    quantity: false,
    reinvest: false,
  });
  const dateValueRef = useRef(dateValue);
  dateValueRef.current = dateValue;
  const descriptionValueRef = useRef(descriptionValue);
  descriptionValueRef.current = descriptionValue;
  const amountFieldRef = useRef(amountField);
  amountFieldRef.current = amountField;
  const quantityValueRef = useRef(quantityValue);
  quantityValueRef.current = quantityValue;
  const reinvestValueRef = useRef(reinvestValue);
  reinvestValueRef.current = reinvestValue;
  const expired = local.expires_at > 0 && local.expires_at <= Date.now();
  const minH = dock === "phone" ? "var(--ft-touch-min)" : "var(--ft-control-h)";

  function syncInputs(
    fields: Record<string, unknown>,
    keys?: readonly string[],
  ) {
    const allow = (key: string) => !keys || keys.includes(key);
    if (allow("date") && !dirtyRef.current.date) {
      setDateValue(draftDateValue(fields));
    }
    if (allow("description") && !dirtyRef.current.description) {
      setDescriptionValue(String(fields.description ?? ""));
    }
    if ((allow("amount") || allow("principal")) && !dirtyRef.current.amount) {
      setAmountField(amountValue(fields));
    }
    if (allow("quantity") && !dirtyRef.current.quantity) {
      setQuantityValue(String(fields.quantity ?? ""));
    }
    if (allow("reinvest_quantity") && !dirtyRef.current.reinvest) {
      setReinvestValue(String(fields.reinvest_quantity ?? ""));
    }
  }

  function mergePendingFields(
    base: Record<string, unknown>,
    includeInFlight: boolean,
  ): Record<string, unknown> {
    const next = { ...base };
    if (includeInFlight) {
      for (const key of inFlightKeysRef.current) {
        if (key in localRef.current.fields) {
          next[key] = localRef.current.fields[key];
        }
      }
    }
    for (const [key, value] of Object.entries(queuedFieldsRef.current)) {
      next[key] = value;
    }
    return next;
  }

  function settleDirty(
    fields: Record<string, unknown>,
    keys: readonly string[],
  ) {
    if (
      keys.includes("date") &&
      dateValueRef.current === draftDateValue(fields)
    ) {
      dirtyRef.current.date = false;
    }
    if (
      keys.includes("description") &&
      descriptionValueRef.current === String(fields.description ?? "")
    ) {
      dirtyRef.current.description = false;
    }
    if (
      (keys.includes("amount") || keys.includes("principal")) &&
      amountFieldRef.current === amountValue(fields)
    ) {
      dirtyRef.current.amount = false;
    }
    if (
      keys.includes("quantity") &&
      quantityValueRef.current === String(fields.quantity ?? "")
    ) {
      dirtyRef.current.quantity = false;
    }
    if (
      keys.includes("reinvest_quantity") &&
      reinvestValueRef.current === String(fields.reinvest_quantity ?? "")
    ) {
      dirtyRef.current.reinvest = false;
    }
  }

  const syncInputsRef = useRef(syncInputs);
  syncInputsRef.current = syncInputs;
  const mergePendingFieldsRef = useRef(mergePendingFields);
  mergePendingFieldsRef.current = mergePendingFields;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      queuedFieldsRef.current = {};
    };
  }, []);

  useEffect(() => {
    if (draft.id !== localRef.current.id) {
      committedRef.current = draft;
      inFlightKeysRef.current = new Set();
      queuedFieldsRef.current = {};
      settledRef.current = false;
      cancellingRef.current = false;
      lastPatchFailedRef.current = false;
      dirtyRef.current = {
        date: false,
        description: false,
        amount: false,
        quantity: false,
        reinvest: false,
      };
      setLocal(draft);
      syncInputsRef.current(draft.fields);
      return;
    }
    const mergedFields = mergePendingFieldsRef.current(draft.fields, true);
    if (dirtyRef.current.description) {
      mergedFields.description = localRef.current.fields.description;
    }
    if (dirtyRef.current.amount) {
      mergedFields.amount = localRef.current.fields.amount;
      mergedFields.principal = localRef.current.fields.principal;
    }
    if (dirtyRef.current.quantity) {
      mergedFields.quantity = localRef.current.fields.quantity;
    }
    if (dirtyRef.current.reinvest) {
      mergedFields.reinvest_quantity =
        localRef.current.fields.reinvest_quantity;
    }
    if (dirtyRef.current.date) {
      mergedFields.date = localRef.current.fields.date;
    }
    const next = { ...draft, fields: mergedFields };
    setLocal(next);
    syncInputsRef.current(mergedFields);
  }, [draft]);

  async function drainPatches() {
    try {
      while (
        mountedRef.current &&
        !settledRef.current &&
        !cancellingRef.current &&
        Object.keys(queuedFieldsRef.current).length > 0
      ) {
        const draftId = committedRef.current.id;
        const batch = queuedFieldsRef.current;
        queuedFieldsRef.current = {};
        lastPatchFailedRef.current = false;
        const batchKeys = Object.keys(batch);
        inFlightKeysRef.current = new Set(batchKeys);
        try {
          const res = await fetch(
            `/api/chat/drafts/${encodeURIComponent(draftId)}`,
            {
              method: "PATCH",
              credentials: "include",
              headers: {
                "content-type": "application/json",
                "Accept-Language": getActiveLocale(),
              },
              body: JSON.stringify({ fields: batch }),
            },
          );
          if (
            !mountedRef.current ||
            settledRef.current ||
            cancellingRef.current ||
            draftId !== committedRef.current.id
          ) {
            break;
          }
          const body = await readJsonBody<{
            draft?: ChatDraftCardModel;
            error?: string;
            code?: string;
          }>(res);
          if (
            !mountedRef.current ||
            settledRef.current ||
            cancellingRef.current ||
            draftId !== committedRef.current.id
          ) {
            break;
          }
          const unqueuedKeys = batchKeys.filter(
            (key) => !(key in queuedFieldsRef.current),
          );
          if (!res.ok || !body?.draft) {
            lastPatchFailedRef.current = true;
            if (res.status === 401) {
              notifySessionExpired();
            }
            const reverted = { ...localRef.current.fields };
            for (const key of unqueuedKeys) {
              reverted[key] = committedRef.current.fields[key];
            }
            const next = { ...localRef.current, fields: reverted };
            localRef.current = next;
            setLocal(next);
            settleDirty(batch, unqueuedKeys);
            syncInputs(reverted, unqueuedKeys);
            setError(
              resolveApiErrorMessage(body, i18n.t("chat:draft.patchError")),
            );
            continue;
          }
          lastPatchFailedRef.current = false;
          committedRef.current = body.draft;
          const mergedFields = mergePendingFields(body.draft.fields, false);
          const next = { ...body.draft, fields: mergedFields };
          localRef.current = next;
          setLocal(next);
          settleDirty(mergedFields, unqueuedKeys);
          syncInputs(mergedFields, unqueuedKeys);
          onUpdated(body.draft);
        } catch {
          if (
            !mountedRef.current ||
            settledRef.current ||
            cancellingRef.current ||
            draftId !== committedRef.current.id
          ) {
            break;
          }
          lastPatchFailedRef.current = true;
          const unqueuedKeys = batchKeys.filter(
            (key) => !(key in queuedFieldsRef.current),
          );
          const reverted = { ...localRef.current.fields };
          for (const key of unqueuedKeys) {
            reverted[key] = committedRef.current.fields[key];
          }
          const next = { ...localRef.current, fields: reverted };
          localRef.current = next;
          setLocal(next);
          settleDirty(batch, unqueuedKeys);
          syncInputs(reverted, unqueuedKeys);
          setError(i18n.t("chat:draft.networkError"));
        }
      }
    } finally {
      inFlightKeysRef.current = new Set();
      inFlightRef.current = null;
      if (mountedRef.current) setPatching(false);
    }
  }

  function patch(fields: Record<string, unknown>) {
    if (!mountedRef.current || settledRef.current || cancellingRef.current) {
      return Promise.resolve();
    }
    lastPatchFailedRef.current = false;
    queuedFieldsRef.current = { ...queuedFieldsRef.current, ...fields };
    setPatching(true);
    setError("");
    setLocal((prev) => ({
      ...prev,
      fields: { ...prev.fields, ...fields },
    }));
    localRef.current = {
      ...localRef.current,
      fields: { ...localRef.current.fields, ...fields },
    };
    if (!inFlightRef.current) {
      inFlightRef.current = drainPatches();
    }
    return inFlightRef.current;
  }

  async function confirm() {
    setBusy(true);
    try {
      const waitedForPatch = Boolean(inFlightRef.current);
      while (inFlightRef.current) {
        await inFlightRef.current;
      }
      if (!mountedRef.current || settledRef.current || cancellingRef.current) {
        return;
      }
      if (
        (waitedForPatch && lastPatchFailedRef.current) ||
        localRef.current.missing.length > 0
      ) {
        return;
      }
      lastPatchFailedRef.current = false;
      setError("");
      const res = await fetch(
        `/api/chat/drafts/${encodeURIComponent(localRef.current.id)}/confirm`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Accept-Language": getActiveLocale() },
        },
      );
      const body = await readJsonBody<{
        result?: { view_path?: string };
        error?: string;
        code?: string;
      }>(res);
      if (!res.ok) {
        if (res.status === 401) {
          notifySessionExpired();
        }
        const message = resolveApiErrorMessage(
          body,
          i18n.t("chat:draft.confirmError"),
        );
        const rawErr = typeof body?.error === "string" ? body.error : "";
        const isExpiredOrCancelled =
          res.status === 409 &&
          (body?.code === "chat_draft_expired" ||
            body?.code === "chat_draft_cancelled" ||
            rawErr.includes("過期") ||
            rawErr.includes("取消"));
        if (isExpiredOrCancelled) {
          settledRef.current = true;
          queuedFieldsRef.current = {};
          onSettled({ status: "cancelled" });
          return;
        }
        setError(message);
        return;
      }
      settledRef.current = true;
      queuedFieldsRef.current = {};
      onSettled({ status: "confirmed", viewPath: body?.result?.view_path });
    } catch {
      if (mountedRef.current) setError(i18n.t("chat:draft.networkError"));
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }

  async function cancel() {
    setBusy(true);
    cancellingRef.current = true;
    setError("");
    try {
      const res = await fetch(
        `/api/chat/drafts/${encodeURIComponent(local.id)}/cancel`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Accept-Language": getActiveLocale() },
        },
      );
      if (!res.ok) {
        if (res.status === 401) {
          notifySessionExpired();
        }
        const body = await readJsonBody<{ error?: string; code?: string }>(res);
        const message = resolveApiErrorMessage(
          body,
          i18n.t("chat:draft.cancelError"),
        );
        const rawErr = typeof body?.error === "string" ? body.error : "";
        const isExpiredOrCancelled =
          res.status === 409 &&
          (body?.code === "chat_draft_expired" ||
            body?.code === "chat_draft_cancelled" ||
            rawErr.includes("過期") ||
            rawErr.includes("取消"));
        if (isExpiredOrCancelled) {
          settledRef.current = true;
          queuedFieldsRef.current = {};
          onSettled({ status: "cancelled" });
          return;
        }
        cancellingRef.current = false;
        setError(message);
        return;
      }
      settledRef.current = true;
      queuedFieldsRef.current = {};
      onSettled({ status: "cancelled" });
    } catch {
      cancellingRef.current = false;
      if (mountedRef.current) setError(i18n.t("chat:draft.networkError"));
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }

  const shown = Object.entries(FIELD_LABEL).filter(
    ([key]) =>
      !SUMMARY_SKIP.has(key) &&
      local.fields[key] != null &&
      local.fields[key] !== "",
  );
  const showQuantity =
    local.kind === "personal_invest_buy" ||
    local.kind === "personal_invest_sell";
  const showReinvest = local.kind === "personal_dividend_drip";
  const isLedger =
    local.kind === "ledger_expense" || local.kind === "ledger_income";
  const choiceOptions = useMemo(() => {
    const out: Record<string, Array<{ value: string; label: string }>> = {};
    for (const [label, rows] of Object.entries(local.choices)) {
      out[label] = rows.map((row) => ({ value: row.id, label: row.name }));
    }
    return out;
  }, [local.choices]);

  const kindLabel = t(`draft.kinds.${local.kind}`, {
    defaultValue: local.kind,
  });
  const cashFlowOptions = getCashFlowOptions(t);
  const capitalKindOptions = getCapitalKindOptions(t);

  return (
    <section
      aria-label={t("draft.ariaLabel")}
      className="glass-panel-light"
      style={{
        marginTop: "var(--ft-space-3)",
        padding: "var(--ft-space-3)",
      }}
    >
      <p className="ft-section-title" style={{ margin: 0 }}>
        {t("draft.pendingTitle", { kind: kindLabel })}
      </p>
      <p className="ft-hint">{t("draft.hint")}</p>
      {expired ? (
        <p role="alert" className="ft-text-danger">
          {t("draft.expired")}
        </p>
      ) : null}
      {isLedger ? <p className="ft-hint">{t("draft.ledgerHint")}</p> : null}
      {shown.length > 0 ? (
        <dl style={{ margin: 0, display: "grid", gap: FIELD_GAP }}>
          {shown.map(([key]) => (
            <div
              key={key}
              style={{ display: "flex", gap: "var(--ft-space-3)" }}
            >
              <dt className="ft-text-muted" style={{ minWidth: LABEL_MIN_W }}>
                {t(`draft.fields.${key}`, { defaultValue: key })}
              </dt>
              <dd style={{ margin: 0 }}>{String(local.fields[key])}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <label
        className="ft-text-muted"
        htmlFor={`chat-draft-date-${local.id}`}
        style={{ display: "block", marginTop: "var(--ft-space-3)" }}
      >
        {t("draft.dateLabel")}
        <DateField
          id={`chat-draft-date-${local.id}`}
          aria-label={t("draft.dateAria")}
          value={dateValue}
          disabled={busy || expired}
          onChange={(next) => {
            dirtyRef.current.date = true;
            setDateValue(next);
            dateValueRef.current = next;
            if (
              /^\d{4}-\d{2}-\d{2}$/.test(next) &&
              next !== local.fields.date
            ) {
              void patch({ date: next });
            } else {
              dirtyRef.current.date = false;
            }
          }}
        />
      </label>
      <label
        className="ft-text-muted"
        style={{ display: "block", marginTop: "var(--ft-space-3)" }}
      >
        {t("draft.descriptionLabel")}
        <input
          className="ark-input"
          aria-label={t("draft.descriptionAria")}
          maxLength={200}
          value={descriptionValue}
          disabled={busy || expired}
          onFocus={() => {
            dirtyRef.current.description = true;
          }}
          onChange={(event) => {
            dirtyRef.current.description = true;
            setDescriptionValue(event.target.value);
            descriptionValueRef.current = event.target.value;
          }}
          onBlur={(event) => {
            const next = event.target.value;
            if (next !== String(local.fields.description ?? "")) {
              void patch({ description: next });
              return;
            }
            dirtyRef.current.description = false;
          }}
          style={{ width: "100%", minHeight: minH }}
        />
      </label>
      {local.kind === "personal_cash" ? (
        <div style={{ marginTop: "var(--ft-space-3)" }}>
          <AppSelect
            aria-label={t("draft.cashFlowAria")}
            value={local.fields.cash_flow === "income" ? "income" : "expense"}
            options={cashFlowOptions}
            disabled={busy || expired}
            onChange={(value) => {
              if (value && value !== local.fields.cash_flow) {
                void patch({ cash_flow: value });
              }
            }}
          />
        </div>
      ) : null}
      {choiceLabelsForKind(local.kind).map((label) => {
        const options = choiceOptions[label] || [];
        const fieldLabel = t(`draft.missing.${label}`, {
          defaultValue: label,
        });
        const missing = local.missing.includes(label);
        if (options.length === 0) {
          if (!missing) return null;
          return (
            <p key={label} role="alert" className="ft-text-danger">
              {t("draft.missingField", { field: fieldLabel })}
            </p>
          );
        }
        const idKey = choiceIdKey(local.kind, label);
        const nameKey = CHOICE_NAME_KEY[label] || `${label}_name`;
        return (
          <div key={label} style={{ marginTop: "var(--ft-space-3)" }}>
            <AppSelect
              aria-label={fieldLabel}
              value={String(local.fields[idKey] || "")}
              placeholder={t("draft.selectField", { field: fieldLabel })}
              disabled={busy || expired}
              options={options}
              onChange={(id) => {
                const picked = (local.choices[label] || []).find(
                  (row) => row.id === id,
                );
                void patch({
                  [idKey]: id,
                  [nameKey]: picked?.name,
                });
              }}
            />
          </div>
        );
      })}
      {local.missing
        .filter((label) => !choiceLabelsForKind(local.kind).includes(label))
        .map((label) => {
          const options = choiceOptions[label] || [];
          const fieldLabel = t(`draft.missing.${label}`, {
            defaultValue: label,
          });
          if (options.length === 0) {
            return (
              <p key={label} role="alert" className="ft-text-danger">
                {t("draft.missingField", { field: fieldLabel })}
              </p>
            );
          }
          return (
            <div key={label} style={{ marginTop: "var(--ft-space-3)" }}>
              <AppSelect
                aria-label={t("draft.selectField", { field: fieldLabel })}
                value=""
                placeholder={t("draft.selectField", { field: fieldLabel })}
                disabled={busy || expired}
                options={options}
                onChange={(id) => {
                  const picked = (local.choices[label] || []).find(
                    (row) => row.id === id,
                  );
                  void patch({
                    [choiceIdKey(local.kind, label)]: id,
                    [CHOICE_NAME_KEY[label] || `${label}_name`]: picked?.name,
                  });
                }}
              />
            </div>
          );
        })}
      {showQuantity ? (
        <label
          className="ft-text-muted"
          style={{ display: "block", marginTop: "var(--ft-space-3)" }}
        >
          {t("draft.quantityLabel")}
          <input
            className="ark-input"
            aria-label={t("draft.quantityAria")}
            value={quantityValue}
            disabled={busy || expired}
            onFocus={() => {
              dirtyRef.current.quantity = true;
            }}
            onChange={(event) => {
              dirtyRef.current.quantity = true;
              setQuantityValue(event.target.value);
              quantityValueRef.current = event.target.value;
            }}
            onBlur={(event) => {
              const n = Number(event.target.value);
              if (Number.isFinite(n) && n > 0 && n !== local.fields.quantity) {
                void patch({ quantity: n });
                return;
              }
              if (!(Number.isFinite(n) && n > 0)) {
                const restored = String(localRef.current.fields.quantity ?? "");
                setQuantityValue(restored);
                quantityValueRef.current = restored;
              }
              dirtyRef.current.quantity = false;
            }}
            style={{ width: "100%", minHeight: minH }}
          />
        </label>
      ) : null}
      {showReinvest ? (
        <label
          className="ft-text-muted"
          style={{ display: "block", marginTop: "var(--ft-space-3)" }}
        >
          {t("draft.reinvestLabel")}
          <input
            className="ark-input"
            aria-label={t("draft.reinvestAria")}
            value={reinvestValue}
            disabled={busy || expired}
            onFocus={() => {
              dirtyRef.current.reinvest = true;
            }}
            onChange={(event) => {
              dirtyRef.current.reinvest = true;
              setReinvestValue(event.target.value);
              reinvestValueRef.current = event.target.value;
            }}
            onBlur={(event) => {
              const n = Number(event.target.value);
              if (
                Number.isFinite(n) &&
                n > 0 &&
                n !== local.fields.reinvest_quantity
              ) {
                void patch({ reinvest_quantity: n });
                return;
              }
              if (!(Number.isFinite(n) && n > 0)) {
                const restored = String(
                  localRef.current.fields.reinvest_quantity ?? "",
                );
                setReinvestValue(restored);
                reinvestValueRef.current = restored;
              }
              dirtyRef.current.reinvest = false;
            }}
            style={{ width: "100%", minHeight: minH }}
          />
        </label>
      ) : null}
      {local.kind === "portfolio_capital" ? (
        <div style={{ marginTop: "var(--ft-space-3)" }}>
          <AppSelect
            aria-label={t("draft.capitalKindAria")}
            value={String(local.fields.capital_kind || "contribute")}
            options={capitalKindOptions}
            disabled={busy || expired}
            onChange={(value) => {
              if (value && value !== local.fields.capital_kind) {
                void patch({ capital_kind: value });
              }
            }}
          />
        </div>
      ) : null}
      <label
        className="ft-text-muted"
        style={{ display: "block", marginTop: "var(--ft-space-3)" }}
      >
        {t("draft.amountLabel")}
        <input
          className="ark-input"
          aria-label={t("draft.amountAria")}
          value={amountField}
          disabled={busy || expired}
          onFocus={() => {
            dirtyRef.current.amount = true;
          }}
          onChange={(event) => {
            dirtyRef.current.amount = true;
            setAmountField(event.target.value);
            amountFieldRef.current = event.target.value;
          }}
          onBlur={(event) => {
            const n = Number(event.target.value);
            const signedPnl =
              local.kind === "portfolio_capital" &&
              local.fields.capital_kind === "pnl";
            if (Number.isFinite(n) && (signedPnl ? n !== 0 : n > 0)) {
              void patch({ amount: n, principal: n });
              return;
            }
            const restored = amountValue(localRef.current.fields);
            setAmountField(restored);
            amountFieldRef.current = restored;
            dirtyRef.current.amount = false;
          }}
          style={{ width: "100%", minHeight: minH }}
        />
      </label>
      {error ? (
        <p role="alert" className="ft-text-danger">
          {error}
        </p>
      ) : null}
      <div
        style={{
          display: "flex",
          gap: "var(--ft-space-3)",
          marginTop: "var(--ft-space-3)",
        }}
      >
        <button
          type="button"
          className="ft-btn"
          disabled={busy || patching || expired || local.missing.length > 0}
          onClick={() => void confirm()}
          style={{
            minHeight: "var(--ft-touch-min)",
            minWidth: "var(--ft-touch-min)",
          }}
        >
          {busy
            ? t("draft.confirming")
            : patching
              ? t("draft.syncing")
              : t("draft.confirm")}
        </button>
        <button
          type="button"
          className="ft-btn ft-btn--ghost"
          disabled={busy}
          onClick={() => void cancel()}
          style={{
            minHeight: "var(--ft-touch-min)",
            minWidth: "var(--ft-touch-min)",
          }}
        >
          {expired ? t("draft.close") : t("draft.cancel")}
        </button>
      </div>
    </section>
  );
}

export const ChatDraftCard = memo(ChatDraftCardInner, (prev, next) => {
  // callback 只依 draft.id 定位 turn，串流重繪時可略過；不要改回用 index。
  return prev.dock === next.dock && draftsEqual(prev.draft, next.draft);
});

export function ChatDraftResultLink({
  viewPath,
  onNavigate,
}: {
  viewPath: string;
  onNavigate: () => void;
}) {
  const { t } = useTranslation("chat");
  return (
    <p style={{ marginTop: "var(--ft-space-3)" }}>
      {t("draft.settled")}
      <Link to={viewPath} onClick={onNavigate}>
        {t("draft.viewEntry")}
      </Link>
    </p>
  );
}

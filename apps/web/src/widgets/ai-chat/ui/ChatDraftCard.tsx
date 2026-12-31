import { memo } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ChatDraftChoiceFields } from "./chatDraftCard/ChatDraftChoiceFields";
import {
  ChatDraftActions,
  ChatDraftCapitalKindSelect,
  ChatDraftDateInput,
  ChatDraftTextInput,
} from "./chatDraftCard/ChatDraftInputs";
import { ChatDraftSummary } from "./chatDraftCard/ChatDraftSummary";
import {
  amountValue,
  type DraftSettledInfo,
  draftsEqual,
} from "./chatDraftCard/helpers";
import { useChatDraftState } from "./chatDraftCard/useChatDraftState";
import type { ChatDraftCardModel } from "./chatHelpers";

function ChatDraftCardInner({
  draft,
  dock,
  onUpdated,
  onSettled,
}: {
  draft: ChatDraftCardModel;
  dock: "desk" | "phone";
  onUpdated: (next: ChatDraftCardModel) => void;
  onSettled: (info: DraftSettledInfo) => void;
}) {
  const { t } = useTranslation("chat");
  const {
    busy,
    patching,
    error,
    local,
    inputs,
    expired,
    choiceOptions,
    setDirty,
    getCurrentFields,
    updateInputField,
    patch,
    confirm,
    cancel,
  } = useChatDraftState({ draft, onUpdated, onSettled });

  const minH = dock === "phone" ? "var(--ft-touch-min)" : "var(--ft-control-h)";
  const disabled = busy || expired;
  const showQuantity =
    local.kind === "personal_invest_buy" ||
    local.kind === "personal_invest_sell";
  const showReinvest = local.kind === "personal_dividend_drip";

  function handlePositiveFieldBlur(
    dirtyKey: "quantity" | "reinvest",
    fieldKey: "quantity" | "reinvest_quantity",
    raw: string,
  ) {
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0 && n !== local.fields[fieldKey]) {
      void patch({ [fieldKey]: n });
      return;
    }
    if (!(Number.isFinite(n) && n > 0)) {
      updateInputField(dirtyKey, String(getCurrentFields()[fieldKey] ?? ""));
    }
    setDirty(dirtyKey, false);
  }

  return (
    <section
      aria-label={t("draft.ariaLabel")}
      className="glass-panel-light"
      style={{
        marginTop: "var(--ft-space-3)",
        padding: "var(--ft-space-3)",
      }}
    >
      <ChatDraftSummary
        kind={local.kind}
        fields={local.fields}
        expired={expired}
      />
      <ChatDraftDateInput
        draftId={local.id}
        value={inputs.date}
        disabled={disabled}
        onChange={(next) => {
          setDirty("date", true);
          updateInputField("date", next);
          if (/^\d{4}-\d{2}-\d{2}$/.test(next) && next !== local.fields.date) {
            void patch({ date: next });
          } else {
            setDirty("date", false);
          }
        }}
      />
      <ChatDraftTextInput
        label={t("draft.descriptionLabel")}
        ariaLabel={t("draft.descriptionAria")}
        maxLength={200}
        value={inputs.description}
        disabled={disabled}
        minHeight={minH}
        onFocus={() => {
          setDirty("description", true);
        }}
        onChange={(value) => {
          setDirty("description", true);
          updateInputField("description", value);
        }}
        onBlur={(next) => {
          if (next !== String(local.fields.description ?? "")) {
            void patch({ description: next });
            return;
          }
          setDirty("description", false);
        }}
      />
      <ChatDraftChoiceFields
        draft={local}
        choiceOptions={choiceOptions}
        disabled={disabled}
        onPatch={patch}
      />
      {showQuantity ? (
        <ChatDraftTextInput
          label={t("draft.quantityLabel")}
          ariaLabel={t("draft.quantityAria")}
          value={inputs.quantity}
          disabled={disabled}
          minHeight={minH}
          onFocus={() => {
            setDirty("quantity", true);
          }}
          onChange={(value) => {
            setDirty("quantity", true);
            updateInputField("quantity", value);
          }}
          onBlur={(raw) => handlePositiveFieldBlur("quantity", "quantity", raw)}
        />
      ) : null}
      {showReinvest ? (
        <ChatDraftTextInput
          label={t("draft.reinvestLabel")}
          ariaLabel={t("draft.reinvestAria")}
          value={inputs.reinvest}
          disabled={disabled}
          minHeight={minH}
          onFocus={() => {
            setDirty("reinvest", true);
          }}
          onChange={(value) => {
            setDirty("reinvest", true);
            updateInputField("reinvest", value);
          }}
          onBlur={(raw) =>
            handlePositiveFieldBlur("reinvest", "reinvest_quantity", raw)
          }
        />
      ) : null}
      {local.kind === "portfolio_capital" ? (
        <ChatDraftCapitalKindSelect
          value={String(local.fields.capital_kind || "contribute")}
          disabled={disabled}
          onChange={(value) => {
            if (value && value !== local.fields.capital_kind) {
              void patch({ capital_kind: value });
            }
          }}
        />
      ) : null}
      <ChatDraftTextInput
        label={t("draft.amountLabel")}
        ariaLabel={t("draft.amountAria")}
        value={inputs.amount}
        disabled={disabled}
        minHeight={minH}
        onFocus={() => {
          setDirty("amount", true);
        }}
        onChange={(value) => {
          setDirty("amount", true);
          updateInputField("amount", value);
        }}
        onBlur={(raw) => {
          const n = Number(raw);
          const signedPnl =
            local.kind === "portfolio_capital" &&
            local.fields.capital_kind === "pnl";
          if (Number.isFinite(n) && (signedPnl ? n !== 0 : n > 0)) {
            void patch({ amount: n, principal: n });
            return;
          }
          updateInputField("amount", amountValue(getCurrentFields()));
          setDirty("amount", false);
        }}
      />
      {error ? (
        <p role="alert" className="ft-text-danger">
          {error}
        </p>
      ) : null}
      <ChatDraftActions
        busy={busy}
        patching={patching}
        expired={expired}
        missingCount={local.missing.length}
        onConfirm={() => void confirm()}
        onCancel={() => void cancel()}
      />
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

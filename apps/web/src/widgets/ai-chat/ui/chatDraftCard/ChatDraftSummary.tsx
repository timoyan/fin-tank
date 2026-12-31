import { useTranslation } from "react-i18next";
import { FIELD_GAP, getShownSummaryEntries, LABEL_MIN_W } from "./helpers";

interface ChatDraftSummaryProps {
  kind: string;
  fields: Record<string, unknown>;
  expired: boolean;
}

export function ChatDraftSummary({
  kind,
  fields,
  expired,
}: ChatDraftSummaryProps) {
  const { t } = useTranslation("chat");
  const shown = getShownSummaryEntries(fields);
  const isLedger = kind === "ledger_expense" || kind === "ledger_income";
  const kindLabel = t(`draft.kinds.${kind}`, { defaultValue: kind });

  return (
    <>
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
              <dd style={{ margin: 0 }}>{String(fields[key])}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </>
  );
}

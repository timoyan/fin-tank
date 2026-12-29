import type React from "react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import type { AuthUser } from "@/shared/auth/authApi";
import { useFinanceStore } from "@/shared/model/finance/store";
import AppSelect from "@/shared/ui/AppSelect";
import { btnPrimary, inputStyle } from "./portfolioBooksDrawerStyles";

type Props = {
  user: AuthUser | null;
  onCreated: (bookId: string) => void;
};

export default function PortfolioBookCreateForm({ user, onCreated }: Props) {
  const { t } = useTranslation("portfolioBooks");
  const currencyLabelId = useId();
  const savePortfolioBook = useFinanceStore((s) => s.savePortfolioBook);
  const [bookCurrency, setBookCurrency] = useState<"TWD" | "USD">("TWD");
  const [name, setName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  const createBook = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setCreateError(t("createForm.nameRequired"));
      return;
    }
    const id = `pbook_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    savePortfolioBook(
      {
        id,
        name: trimmed,
        status: "open",
        owner_user_id: user?.id ?? null,
        currency: bookCurrency,
        sharing_paused: 0,
        sharing_paused_at: null,
        is_deleted: 0,
      },
      {
        ownerUserId: user?.id ?? null,
        ownerNickname: user?.nickname ?? null,
      },
    );
    setBookCurrency("TWD");
    onCreated(id);
  };

  return (
    <form
      onSubmit={createBook}
      style={{ display: "flex", flexDirection: "column", gap: "12px" }}
    >
      <h2
        style={{
          margin: 0,
          color: "var(--ft-accent-text)",
          fontSize: "1.15rem",
        }}
      >
        {t("createForm.title")}
      </h2>
      <p
        style={{
          margin: 0,
          fontSize: "0.75rem",
          color: "var(--ft-text-muted)",
        }}
      >
        {t("createForm.subtitle")}
      </p>
      <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
        {t("createForm.name")}
        <input
          style={{ ...inputStyle, marginTop: 4 }}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          placeholder={t("createForm.namePlaceholder")}
        />
      </label>
      <div style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
        <span id={currencyLabelId}>{t("createForm.currency")}</span>
        <div style={{ marginTop: 4 }}>
          <AppSelect
            value={bookCurrency}
            onChange={(v) => setBookCurrency(v === "USD" ? "USD" : "TWD")}
            options={[
              { value: "TWD", label: t("createForm.currencyTwd") },
              { value: "USD", label: t("createForm.currencyUsd") },
            ]}
            aria-labelledby={currencyLabelId}
          />
        </div>
      </div>
      <p
        style={{ margin: 0, fontSize: "0.7rem", color: "var(--ft-text-faint)" }}
      >
        {t("createForm.currencyHint")}
      </p>
      {createError ? (
        <p
          style={{
            margin: 0,
            color: "var(--ft-danger-text)",
            fontSize: "0.8rem",
          }}
        >
          {createError}
        </p>
      ) : null}
      <button type="submit" style={btnPrimary}>
        {t("createForm.submit")}
      </button>
    </form>
  );
}

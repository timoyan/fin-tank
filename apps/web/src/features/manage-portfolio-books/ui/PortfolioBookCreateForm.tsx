import type React from "react";
import { useId, useState } from "react";
import type { AuthUser } from "@/shared/auth/authApi";
import { useFinanceStore } from "@/shared/model/finance/store";
import AppSelect from "@/shared/ui/AppSelect";
import { btnPrimary, inputStyle } from "./portfolioBooksDrawerStyles";

type Props = {
  user: AuthUser | null;
  onCreated: (bookId: string) => void;
};

export default function PortfolioBookCreateForm({ user, onCreated }: Props) {
  const currencyLabelId = useId();
  const savePortfolioBook = useFinanceStore((s) => s.savePortfolioBook);
  const [bookCurrency, setBookCurrency] = useState<"TWD" | "USD">("TWD");
  const [name, setName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  const createBook = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setCreateError("請輸入投資簿名稱");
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
        新增投資簿
      </h2>
      <p
        style={{
          margin: 0,
          fontSize: "0.75rem",
          color: "var(--ft-text-muted)",
        }}
      >
        投資簿與個人水箱／持倉分開；簿內買入、賣出、改市價都不會動到個人水箱餘額。
      </p>
      <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
        名稱
        <input
          style={{ ...inputStyle, marginTop: 4 }}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          placeholder="例如：家庭 ETF"
        />
      </label>
      <div style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
        <span id={currencyLabelId}>幣別</span>
        <div style={{ marginTop: 4 }}>
          <AppSelect
            value={bookCurrency}
            onChange={(v) => setBookCurrency(v === "USD" ? "USD" : "TWD")}
            options={[
              { value: "TWD", label: "TWD（台幣）" },
              { value: "USD", label: "USD（美金）" },
            ]}
            aria-labelledby={currencyLabelId}
          />
        </div>
      </div>
      <p
        style={{ margin: 0, fontSize: "0.7rem", color: "var(--ft-text-faint)" }}
      >
        資本帳戶（本金／增資／減資／獲利）以此幣別記帳；建立後不建議更改。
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
        建立
      </button>
    </form>
  );
}

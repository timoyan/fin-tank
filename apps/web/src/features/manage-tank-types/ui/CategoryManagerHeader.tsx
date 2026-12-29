import { useTranslation } from "react-i18next";

export function CategoryManagerHeader({ embedded }: { embedded: boolean }) {
  const { t } = useTranslation("tanks");
  if (embedded) return null;
  return (
    <h2
      style={{
        margin: "0 0 0.5rem 0",
        fontSize: "1.1rem",
        color: "var(--ft-text-secondary)",
        fontWeight: "bold",
      }}
    >
      {t("categories.header")}
    </h2>
  );
}

export function CategoryManagerHeader({ embedded }: { embedded: boolean }) {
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
      ⚙️ 科目與水箱設定
    </h2>
  );
}

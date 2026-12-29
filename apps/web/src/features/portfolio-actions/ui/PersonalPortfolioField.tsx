import type React from "react";

export function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 4,
        fontSize: "0.75rem",
        color: "var(--ft-text-dim)",
      }}
    >
      <span>{label}</span>
      {children}
    </div>
  );
}

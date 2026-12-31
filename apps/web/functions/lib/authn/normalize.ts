/** Shared email and nickname normalization helpers (leaf module). */

/** Normalize email */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeNickname(raw: string, emailFallback: string): string {
  const n = raw.trim().replace(/\s+/g, " ");
  if (n.length >= 1 && n.length <= 32) return n;
  const local = emailFallback.split("@")[0]?.trim();
  return local || "使用者";
}

export const DEFAULT_EMAIL_DOMAINS = [
  "gmail.com",
  "icloud.com",
  "outlook.com",
  "yahoo.com.tw",
  "hotmail.com",
  "proton.me",
] as const;

export type EmailSuggestMode = "at" | "always";

export type EmailSuggestion = {
  domain: string;
  value: string;
  label: string;
};

/**
 * Compute inline email domain suffix suggestions for the current input value.
 * Returns `[]` on empty input, whitespace, bare `@`, multiple `@`, or exact domain match.
 */
export function getEmailSuffixSuggestions(
  rawValue: string,
  options?: { mode?: EmailSuggestMode; domains?: readonly string[] },
): EmailSuggestion[] {
  if (!rawValue || /\s/.test(rawValue)) return [];
  const domains = options?.domains ?? DEFAULT_EMAIL_DOMAINS;
  const mode = options?.mode ?? "always";
  const atIndex = rawValue.indexOf("@");

  if (atIndex === -1) {
    if (mode === "at") return [];
    return domains.map((domain) => ({
      domain,
      value: `${rawValue}@${domain}`,
      label: `@${domain}`,
    }));
  }

  if (atIndex === 0 || rawValue.indexOf("@", atIndex + 1) !== -1) {
    return [];
  }

  const local = rawValue.slice(0, atIndex);
  const typedDomain = rawValue.slice(atIndex + 1).toLowerCase();
  if (domains.some((d) => d.toLowerCase() === typedDomain)) {
    return [];
  }

  return domains
    .filter((d) => d.toLowerCase().startsWith(typedDomain))
    .map((domain) => ({
      domain,
      value: `${local}@${domain}`,
      label: `@${domain}`,
    }));
}

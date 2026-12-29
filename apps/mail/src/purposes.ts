export type MailPurpose = "password_reset" | "registration";

const PURPOSE_FROM_ENV: Record<MailPurpose, string> = {
  password_reset: "FROM_PASSWORD_RESET",
  registration: "FROM_REGISTRATION",
};

export function isMailPurpose(value: string): value is MailPurpose {
  return value === "password_reset" || value === "registration";
}

export function fromAddressForPurpose(
  purpose: MailPurpose,
  env: Record<string, string | undefined>,
): string | null {
  const key = PURPOSE_FROM_ENV[purpose];
  const from = (env[key] || "").trim();
  return from || null;
}

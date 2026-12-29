/**
 * Bilingual transactional email templates (en / zh-TW) for Fin Tank.
 * Used by emailVerification.ts, passwordReset.ts, and authn/emailChange.ts.
 */

import { DEFAULT_LOCALE, type SupportedLocale } from "./locale";

export type TransactionalEmailContent = {
  subject: string;
  text: string;
  html: string;
};

function resolveTemplateLocale(locale?: SupportedLocale): SupportedLocale {
  return locale === "zh-TW" ? "zh-TW" : DEFAULT_LOCALE;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function verificationEmailTemplate(
  link: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
): TransactionalEmailContent {
  const safeLink = escapeHtml(link);
  if (resolveTemplateLocale(locale) === "zh-TW") {
    return {
      subject: "Fin Tank 信箱驗證",
      text: `請在一小時內開啟此連結以驗證您的 Fin Tank 帳號：\n${link}\n\n若你沒有註冊，請忽略此信。`,
      html: `<p>請在一小時內開啟此連結以驗證您的 Fin Tank 帳號：</p><p><a href="${safeLink}">${safeLink}</a></p><p>若你沒有註冊，請忽略此信。</p>`,
    };
  }
  return {
    subject: "Verify your Fin Tank email",
    text: `Please open this link within 1 hour to verify your Fin Tank account:\n${link}\n\nIf you did not sign up, you can safely ignore this email.`,
    html: `<p>Please open this link within 1 hour to verify your Fin Tank account:</p><p><a href="${safeLink}">${safeLink}</a></p><p>If you did not sign up, you can safely ignore this email.</p>`,
  };
}

export function accountExistsEmailTemplate(
  loginLink: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
): TransactionalEmailContent {
  const safeLoginLink = escapeHtml(loginLink);
  if (resolveTemplateLocale(locale) === "zh-TW") {
    return {
      subject: "Fin Tank 帳號提醒",
      text: `有人（希望是您本人）剛才嘗試使用此信箱註冊 Fin Tank 帳號。\n\n不過，此信箱已經完成註冊。\n\n您可以直接從這裡登入：${loginLink}\n\n若您忘記密碼，可在登入頁面申請重設密碼。`,
      html: `<p>有人（希望是您本人）剛才嘗試使用此信箱註冊 Fin Tank 帳號。</p><p>不過，此信箱已經完成註冊。</p><p>您可以直接從這裡登入：<a href="${safeLoginLink}">${safeLoginLink}</a></p><p>若您忘記密碼，可在登入頁面申請重設密碼。</p>`,
    };
  }
  return {
    subject: "Fin Tank Account Notice",
    text: `Someone (hopefully you) just tried to register a Fin Tank account with this email address.\n\nHowever, this email is already registered.\n\nYou can log in here: ${loginLink}\n\nIf you forgot your password, you can reset it from the login page.`,
    html: `<p>Someone (hopefully you) just tried to register a Fin Tank account with this email address.</p><p>However, this email is already registered.</p><p>You can log in here: <a href="${safeLoginLink}">${safeLoginLink}</a></p><p>If you forgot your password, you can reset it from the login page.</p>`,
  };
}

export function passwordResetEmailTemplate(
  link: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
): TransactionalEmailContent {
  const safeLink = escapeHtml(link);
  if (resolveTemplateLocale(locale) === "zh-TW") {
    return {
      subject: "Fin Tank 重設密碼",
      text: `請在一小時內開啟此連結重設 Fin Tank 密碼：\n${link}\n\n若你沒有申請，請忽略此信。`,
      html: `<p>請在一小時內開啟此連結重設 Fin Tank 密碼：</p><p><a href="${safeLink}">${safeLink}</a></p><p>若你沒有申請，請忽略此信。</p>`,
    };
  }
  return {
    subject: "Reset your Fin Tank password",
    text: `Please open this link within 1 hour to reset your Fin Tank password:\n${link}\n\nIf you did not request a password reset, you can safely ignore this email.`,
    html: `<p>Please open this link within 1 hour to reset your Fin Tank password:</p><p><a href="${safeLink}">${safeLink}</a></p><p>If you did not request a password reset, you can safely ignore this email.</p>`,
  };
}

export function emailChangeEmailTemplate(
  link: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
): TransactionalEmailContent {
  const safeLink = escapeHtml(link);
  if (resolveTemplateLocale(locale) === "zh-TW") {
    return {
      subject: "Fin Tank 信箱變更確認",
      text: `請在一小時內開啟此連結以確認變更您的 Fin Tank 帳號信箱：\n${link}\n\n若您未申請變更信箱，請忽略此信。`,
      html: `<p>請在一小時內開啟此連結以確認變更您的 Fin Tank 帳號信箱：</p><p><a href="${safeLink}">${safeLink}</a></p><p>若您未申請變更信箱，請忽略此信。</p>`,
    };
  }
  return {
    subject: "Confirm your Fin Tank email change",
    text: `Please open this link within 1 hour to confirm changing your Fin Tank account email:\n${link}\n\nIf you did not request this change, you can safely ignore this email.`,
    html: `<p>Please open this link within 1 hour to confirm changing your Fin Tank account email:</p><p><a href="${safeLink}">${safeLink}</a></p><p>If you did not request this change, you can safely ignore this email.</p>`,
  };
}

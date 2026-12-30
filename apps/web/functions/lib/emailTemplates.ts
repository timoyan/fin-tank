/**
 * Localized transactional email templates (en / zh-TW / ja / ko) for Fin Tank.
 * Used by emailVerification.ts, passwordReset.ts, and authn/emailChange.ts.
 */

import { DEFAULT_LOCALE, type SupportedLocale } from "./locale";

export type TransactionalEmailContent = {
  subject: string;
  text: string;
  html: string;
};

function resolveTemplateLocale(locale?: SupportedLocale): SupportedLocale {
  if (locale === "zh-TW" || locale === "ja" || locale === "ko") {
    return locale;
  }
  return DEFAULT_LOCALE;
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
  switch (resolveTemplateLocale(locale)) {
    case "zh-TW":
      return {
        subject: "Fin Tank 信箱驗證",
        text: `請在一小時內開啟此連結以驗證您的 Fin Tank 帳號：\n${link}\n\n若你沒有註冊，請忽略此信。`,
        html: `<p>請在一小時內開啟此連結以驗證您的 Fin Tank 帳號：</p><p><a href="${safeLink}">${safeLink}</a></p><p>若你沒有註冊，請忽略此信。</p>`,
      };
    case "ja":
      return {
        subject: "Fin Tank メールアドレス認証",
        text: `Fin Tank アカウントを認証するため、1時間以内に次のリンクを開いてください：\n${link}\n\n心当たりがない場合は、このメールを無視してください。`,
        html: `<p>Fin Tank アカウントを認証するため、1時間以内に次のリンクを開いてください：</p><p><a href="${safeLink}">${safeLink}</a></p><p>心当たりがない場合は、このメールを無視してください。</p>`,
      };
    case "ko":
      return {
        subject: "Fin Tank 이메일 인증",
        text: `Fin Tank 계정을 인증하려면 1시간 이내에 아래 링크를 열어 주세요:\n${link}\n\n본인이 가입하지 않았다면 이 메일을 무시하셔도 됩니다.`,
        html: `<p>Fin Tank 계정을 인증하려면 1시간 이내에 아래 링크를 열어 주세요:</p><p><a href="${safeLink}">${safeLink}</a></p><p>본인이 가입하지 않았다면 이 메일을 무시하셔도 됩니다.</p>`,
      };
    default:
      return {
        subject: "Verify your Fin Tank email",
        text: `Please open this link within 1 hour to verify your Fin Tank account:\n${link}\n\nIf you did not sign up, you can safely ignore this email.`,
        html: `<p>Please open this link within 1 hour to verify your Fin Tank account:</p><p><a href="${safeLink}">${safeLink}</a></p><p>If you did not sign up, you can safely ignore this email.</p>`,
      };
  }
}

export function accountExistsEmailTemplate(
  loginLink: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
): TransactionalEmailContent {
  const safeLoginLink = escapeHtml(loginLink);
  switch (resolveTemplateLocale(locale)) {
    case "zh-TW":
      return {
        subject: "Fin Tank 帳號提醒",
        text: `有人（希望是您本人）剛才嘗試使用此信箱註冊 Fin Tank 帳號。\n\n不過，此信箱已經完成註冊。\n\n您可以直接從這裡登入：${loginLink}\n\n若您忘記密碼，可在登入頁面申請重設密碼。`,
        html: `<p>有人（希望是您本人）剛才嘗試使用此信箱註冊 Fin Tank 帳號。</p><p>不過，此信箱已經完成註冊。</p><p>您可以直接從這裡登入：<a href="${safeLoginLink}">${safeLoginLink}</a></p><p>若您忘記密碼，可在登入頁面申請重設密碼。</p>`,
      };
    case "ja":
      return {
        subject: "Fin Tank アカウントのお知らせ",
        text: `このメールアドレスを使用して Fin Tank アカウントの新規登録が試みられました。\n\nただし、このメールアドレスは既に登録されています。\n\nこちらからログインできます：${loginLink}\n\nパスワードをお忘れの場合は、ログインページから再設定できます。`,
        html: `<p>このメールアドレスを使用して Fin Tank アカウントの新規登録が試みられました。</p><p>ただし、このメールアドレスは既に登録されています。</p><p>こちらからログインできます：<a href="${safeLoginLink}">${safeLoginLink}</a></p><p>パスワードをお忘れの場合は、ログインページから再設定できます。</p>`,
      };
    case "ko":
      return {
        subject: "Fin Tank 계정 안내",
        text: `누군가(본인이시길 바랍니다) 이 이메일 주소로 Fin Tank 계정 가입을 시도했습니다.\n\n하지만 이 이메일은 이미 등록되어 있습니다.\n\n여기에서 바로 로그인할 수 있습니다: ${loginLink}\n\n비밀번호를 잊으셨다면 로그인 페이지에서 재설정할 수 있습니다.`,
        html: `<p>누군가(본인이시길 바랍니다) 이 이메일 주소로 Fin Tank 계정 가입을 시도했습니다.</p><p>하지만 이 이메일은 이미 등록되어 있습니다.</p><p>여기에서 바로 로그인할 수 있습니다: <a href="${safeLoginLink}">${safeLoginLink}</a></p><p>비밀번호를 잊으셨다면 로그인 페이지에서 재설정할 수 있습니다.</p>`,
      };
    default:
      return {
        subject: "Fin Tank Account Notice",
        text: `Someone (hopefully you) just tried to register a Fin Tank account with this email address.\n\nHowever, this email is already registered.\n\nYou can log in here: ${loginLink}\n\nIf you forgot your password, you can reset it from the login page.`,
        html: `<p>Someone (hopefully you) just tried to register a Fin Tank account with this email address.</p><p>However, this email is already registered.</p><p>You can log in here: <a href="${safeLoginLink}">${safeLoginLink}</a></p><p>If you forgot your password, you can reset it from the login page.</p>`,
      };
  }
}

export function passwordResetEmailTemplate(
  link: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
): TransactionalEmailContent {
  const safeLink = escapeHtml(link);
  switch (resolveTemplateLocale(locale)) {
    case "zh-TW":
      return {
        subject: "Fin Tank 重設密碼",
        text: `請在一小時內開啟此連結重設 Fin Tank 密碼：\n${link}\n\n若你沒有申請，請忽略此信。`,
        html: `<p>請在一小時內開啟此連結重設 Fin Tank 密碼：</p><p><a href="${safeLink}">${safeLink}</a></p><p>若你沒有申請，請忽略此信。</p>`,
      };
    case "ja":
      return {
        subject: "Fin Tank パスワード再設定",
        text: `Fin Tank のパスワードを再設定するため、1時間以内に次のリンクを開いてください：\n${link}\n\n申請していない場合は、このメールを無視してください。`,
        html: `<p>Fin Tank のパスワードを再設定するため、1時間以内に次のリンクを開いてください：</p><p><a href="${safeLink}">${safeLink}</a></p><p>申請していない場合は、このメールを無視してください。</p>`,
      };
    case "ko":
      return {
        subject: "Fin Tank 비밀번호 재설정",
        text: `Fin Tank 비밀번호를 재설정하려면 1시간 이내에 아래 링크를 열어 주세요:\n${link}\n\n요청하지 않았다면 이 메일을 무시하셔도 됩니다.`,
        html: `<p>Fin Tank 비밀번호를 재설정하려면 1시간 이내에 아래 링크를 열어 주세요:</p><p><a href="${safeLink}">${safeLink}</a></p><p>요청하지 않았다면 이 메일을 무시하셔도 됩니다.</p>`,
      };
    default:
      return {
        subject: "Reset your Fin Tank password",
        text: `Please open this link within 1 hour to reset your Fin Tank password:\n${link}\n\nIf you did not request a password reset, you can safely ignore this email.`,
        html: `<p>Please open this link within 1 hour to reset your Fin Tank password:</p><p><a href="${safeLink}">${safeLink}</a></p><p>If you did not request a password reset, you can safely ignore this email.</p>`,
      };
  }
}

export function emailChangeEmailTemplate(
  link: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
): TransactionalEmailContent {
  const safeLink = escapeHtml(link);
  switch (resolveTemplateLocale(locale)) {
    case "zh-TW":
      return {
        subject: "Fin Tank 信箱變更確認",
        text: `請在一小時內開啟此連結以確認變更您的 Fin Tank 帳號信箱：\n${link}\n\n若您未申請變更信箱，請忽略此信。`,
        html: `<p>請在一小時內開啟此連結以確認變更您的 Fin Tank 帳號信箱：</p><p><a href="${safeLink}">${safeLink}</a></p><p>若您未申請變更信箱，請忽略此信。</p>`,
      };
    case "ja":
      return {
        subject: "Fin Tank メールアドレス変更の確認",
        text: `Fin Tank アカウントのメールアドレス変更を確定するため、1時間以内に次のリンクを開いてください：\n${link}\n\n変更を申請していない場合は、このメールを無視してください。`,
        html: `<p>Fin Tank アカウントのメールアドレス変更を確定するため、1時間以内に次のリンクを開いてください：</p><p><a href="${safeLink}">${safeLink}</a></p><p>変更を申請していない場合は、このメールを無視してください。</p>`,
      };
    case "ko":
      return {
        subject: "Fin Tank 이메일 변경 확인",
        text: `Fin Tank 계정의 이메일 변경을 확인하려면 1시간 이내에 아래 링크를 열어 주세요:\n${link}\n\n변경 요청을 하지 않았다면 이 메일을 무시하셔도 됩니다.`,
        html: `<p>Fin Tank 계정의 이메일 변경을 확인하려면 1시간 이내에 아래 링크를 열어 주세요:</p><p><a href="${safeLink}">${safeLink}</a></p><p>변경 요청을 하지 않았다면 이 메일을 무시하셔도 됩니다.</p>`,
      };
    default:
      return {
        subject: "Confirm your Fin Tank email change",
        text: `Please open this link within 1 hour to confirm changing your Fin Tank account email:\n${link}\n\nIf you did not request this change, you can safely ignore this email.`,
        html: `<p>Please open this link within 1 hour to confirm changing your Fin Tank account email:</p><p><a href="${safeLink}">${safeLink}</a></p><p>If you did not request this change, you can safely ignore this email.</p>`,
      };
  }
}

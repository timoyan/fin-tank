import { describe, expect, it } from "vitest";
import {
  accountExistsEmailTemplate,
  emailChangeEmailTemplate,
  passwordResetEmailTemplate,
  verificationEmailTemplate,
} from "./emailTemplates";

describe("emailTemplates", () => {
  const link = "https://fin-tank.com/action?token=abc123";

  it("renders verificationEmailTemplate in en and zh-TW preserving the link", () => {
    const en = verificationEmailTemplate(link, "en");
    expect(en.subject).toBe("Verify your Fin Tank email");
    expect(en.text).toContain(link);
    expect(en.html).toContain(`<a href="${link}">${link}</a>`);

    const zh = verificationEmailTemplate(link, "zh-TW");
    expect(zh.subject).toBe("Fin Tank 信箱驗證");
    expect(zh.text).toContain(link);
    expect(zh.html).toContain(`<a href="${link}">${link}</a>`);

    const def = verificationEmailTemplate(link);
    expect(def.subject).toBe(en.subject);
  });

  it("renders accountExistsEmailTemplate in en and zh-TW preserving the login link", () => {
    const login = "https://fin-tank.com/login";
    const en = accountExistsEmailTemplate(login, "en");
    expect(en.subject).toBe("Fin Tank Account Notice");
    expect(en.text).toContain(login);
    expect(en.html).toContain(`<a href="${login}">${login}</a>`);

    const zh = accountExistsEmailTemplate(login, "zh-TW");
    expect(zh.subject).toBe("Fin Tank 帳號提醒");
    expect(zh.text).toContain(login);
    expect(zh.html).toContain(`<a href="${login}">${login}</a>`);
  });

  it("renders passwordResetEmailTemplate in en and zh-TW preserving the link", () => {
    const en = passwordResetEmailTemplate(link, "en");
    expect(en.subject).toBe("Reset your Fin Tank password");
    expect(en.text).toContain(link);
    expect(en.html).toContain(`<a href="${link}">${link}</a>`);

    const zh = passwordResetEmailTemplate(link, "zh-TW");
    expect(zh.subject).toBe("Fin Tank 重設密碼");
    expect(zh.text).toContain(link);
    expect(zh.html).toContain(`<a href="${link}">${link}</a>`);
  });

  it("renders emailChangeEmailTemplate in en and zh-TW preserving the link", () => {
    const en = emailChangeEmailTemplate(link, "en");
    expect(en.subject).toBe("Confirm your Fin Tank email change");
    expect(en.text).toContain(link);
    expect(en.html).toContain(`<a href="${link}">${link}</a>`);

    const zh = emailChangeEmailTemplate(link, "zh-TW");
    expect(zh.subject).toBe("Fin Tank 信箱變更確認");
    expect(zh.text).toContain(link);
    expect(zh.html).toContain(`<a href="${link}">${link}</a>`);
  });

  it("renders all 4 templates in ja and ko with HTML escaping", () => {
    const queryLink = "https://fin-tank.com/verify?token=abc&ref=1";
    const escaped = "https://fin-tank.com/verify?token=abc&amp;ref=1";

    const jaVerify = verificationEmailTemplate(queryLink, "ja");
    expect(jaVerify.subject).toBe("Fin Tank メールアドレス認証");
    expect(jaVerify.text).toContain(queryLink);
    expect(jaVerify.html).toContain(`<a href="${escaped}">${escaped}</a>`);

    const koVerify = verificationEmailTemplate(queryLink, "ko");
    expect(koVerify.subject).toBe("Fin Tank 이메일 인증");
    expect(koVerify.text).toContain(queryLink);
    expect(koVerify.html).toContain(`<a href="${escaped}">${escaped}</a>`);

    expect(accountExistsEmailTemplate(link, "ja").subject).toBe(
      "Fin Tank アカウントのお知らせ",
    );
    expect(accountExistsEmailTemplate(link, "ko").subject).toBe(
      "Fin Tank 계정 안내",
    );

    expect(passwordResetEmailTemplate(link, "ja").subject).toBe(
      "Fin Tank パスワード再設定",
    );
    expect(passwordResetEmailTemplate(link, "ko").subject).toBe(
      "Fin Tank 비밀번호 재설정",
    );

    expect(emailChangeEmailTemplate(link, "ja").subject).toBe(
      "Fin Tank メールアドレス変更の確認",
    );
    expect(emailChangeEmailTemplate(link, "ko").subject).toBe(
      "Fin Tank 이메일 변경 확인",
    );
  });

  it("escapes HTML special characters in html while keeping text raw", () => {
    const queryLink = "https://fin-tank.com/verify?token=abc&ref=1";
    const escaped = "https://fin-tank.com/verify?token=abc&amp;ref=1";
    const en = verificationEmailTemplate(queryLink, "en");
    expect(en.text).toContain(queryLink);
    expect(en.html).toContain(`<a href="${escaped}">${escaped}</a>`);
  });
});

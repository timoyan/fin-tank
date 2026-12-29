import { useTranslation } from "react-i18next";

/** 登入後第一個焦點：跳過側欄或手機頂欄，進到主要內容。 */
export function SkipToMain() {
  const { t } = useTranslation("shell");
  return (
    <a className="ft-skip" href="#main">
      {t("skipToMain")}
    </a>
  );
}

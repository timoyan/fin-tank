/** Prior-turn sanitization and user-text extraction for practice chat reads. */
import type { SupportedLocale } from "#fn/locale";
import { isPlainObject } from "./tools";

/** Blank and non-strings never reach the model. */
export function chatUserText(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const text = (body as { text?: unknown }).text;
  return typeof text === "string" ? text.trim() : "";
}

/** No amounts, and no selected name in the tool result. */
const PRIOR_ASSISTANT = "已回答。金額不可沿用。";
const IMAGE_USER_PLACEHOLDER = "[使用者附上一張圖片]";
export const IMAGE_SUMMARY_PREFIXES: Record<SupportedLocale, string> = {
  "zh-TW": "圖片摘要：",
  en: "Image summary: ",
  ja: "画像要約：",
  ko: "이미지 요약: ",
};
const IMAGE_SUMMARY_PREFIX_RE =
  /^(?:圖片摘要：|画像要約：|이미지 요약:\s*|image summary:\s*)/i;

export function imageSummaryPrefixForLocale(
  locale: SupportedLocale = "zh-TW",
): string {
  return IMAGE_SUMMARY_PREFIXES[locale] ?? IMAGE_SUMMARY_PREFIXES["zh-TW"];
}

export function formatImageSummary(
  text: string,
  locale?: SupportedLocale,
): string {
  const matched = IMAGE_SUMMARY_PREFIX_RE.exec(text);
  const body = matched ? text.slice(matched[0].length) : text;
  const prefix = locale
    ? imageSummaryPrefixForLocale(locale)
    : (matched?.[0] ?? IMAGE_SUMMARY_PREFIXES["zh-TW"]);
  return `${prefix}${[...body].slice(0, 1200).join("")}`;
}

function precedingUserHadImage(
  prior: unknown[],
  assistantIndex: number,
): boolean {
  for (let j = assistantIndex - 1; j >= 0; j--) {
    const prev = prior[j];
    if (!isPlainObject(prev)) continue;
    if (prev.role !== "user" && prev.role !== "assistant") continue;
    if (typeof prev.text !== "string") continue;
    const prevText = prev.text.trim();
    if (!prevText) continue;
    if (prev.role !== "user") return false;
    return prev.hasImage === true || prevText === IMAGE_USER_PLACEHOLDER;
  }
  return false;
}

/** True when the sanitized prior ends on a preserved image-analysis summary. */
export function priorEndedWithImageSummary(
  prior: ReadonlyArray<{ role: string; content: string }>,
): boolean {
  const last = prior[prior.length - 1];
  return (
    last?.role === "assistant" && IMAGE_SUMMARY_PREFIX_RE.test(last.content)
  );
}

function jsonHasNumber(v: unknown): boolean {
  if (typeof v === "number") return true;
  if (Array.isArray(v)) return v.some(jsonHasNumber);
  if (v && typeof v === "object") {
    return Object.values(v as Record<string, unknown>).some(jsonHasNumber);
  }
  return false;
}

/** Walk order: each object with a string name, optional start_date. */
function collectPriorNames(v: unknown, out: string[]): void {
  if (Array.isArray(v)) {
    for (const item of v) collectPriorNames(item, out);
    return;
  }
  if (!v || typeof v !== "object") return;
  const o = v as Record<string, unknown>;
  if (typeof o.name === "string" && o.name) {
    out.push(
      typeof o.start_date === "string" && o.start_date
        ? `${o.name}（${o.start_date}）`
        : o.name,
    );
  }
  for (const child of Object.values(o)) collectPriorNames(child, out);
}

/** Name plus start_date only. Stop at that object so nested people are not a menu. */
function collectDatedNames(v: unknown, out: string[]): void {
  if (Array.isArray(v)) {
    for (const item of v) collectDatedNames(item, out);
    return;
  }
  if (!v || typeof v !== "object") return;
  const o = v as Record<string, unknown>;
  if (
    typeof o.name === "string" &&
    o.name &&
    typeof o.start_date === "string" &&
    o.start_date
  ) {
    out.push(`${o.name}（${o.start_date}）`);
    return;
  }
  for (const child of Object.values(o)) collectDatedNames(child, out);
}

function capPriorNames(names: string[]): string {
  // ponytail: first 20 names, then 800 code points, same cap as a user turn
  const joined = names.slice(0, 20).join("、");
  return [...joined].slice(0, 800).join("");
}

/**
 * Shrink a raw tool JSON string for the next turn.
 * No numbers → name list. Numbers with name+start_date → 已選定, amounts dropped.
 * Numbers without that identity, non-JSON, or no names → PRIOR_ASSISTANT.
 */
export function priorFromRead(raw: string): string {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return PRIOR_ASSISTANT;
  }
  if (jsonHasNumber(value)) {
    const selected: string[] = [];
    collectDatedNames(value, selected);
    if (selected.length === 0) return PRIOR_ASSISTANT;
    return `已選定：${capPriorNames(selected)}。金額不可沿用。`;
  }
  const names: string[] = [];
  collectPriorNames(value, names);
  if (names.length === 0) return PRIOR_ASSISTANT;
  return capPriorNames(names);
}

/** Short window of finished turns for follow-ups. Junk is dropped, never thrown. */
export function chatPrior(
  body: unknown,
  locale?: SupportedLocale,
): { role: string; content: string }[] {
  const prior = isPlainObject(body) ? body.prior : undefined;
  if (!Array.isArray(prior)) return [];
  const kept: { role: string; content: string }[] = [];
  // Walk from the end so skipped junk does not eat the 6-item window.
  for (let i = prior.length - 1; i >= 0 && kept.length < 6; i--) {
    const t = prior[i];
    if (!isPlainObject(t)) continue;
    if (t.role !== "user" && t.role !== "assistant") continue;
    if (typeof t.text !== "string") continue;
    const text = t.text.trim();
    if (text) {
      const hasToolContext =
        typeof t.context === "string" &&
        t.context.trim() !== "" &&
        t.context.trim() !== "[]";
      kept.push({
        role: t.role,
        content:
          t.role === "assistant"
            ? hasToolContext
              ? priorFromRead(t.context as string)
              : precedingUserHadImage(prior, i)
                ? formatImageSummary(text, locale)
                : PRIOR_ASSISTANT
            : [...text].slice(0, 800).join(""),
      });
    }
  }
  kept.reverse();
  const out: typeof kept = [];
  for (const m of kept) {
    if (out[out.length - 1]?.role === m.role) out.pop(); // keep the later one
    out.push(m);
  }
  if (out[0]?.role === "assistant") out.shift();
  // The current question is appended after prior, so it must not end on a user.
  if (out[out.length - 1]?.role === "user") out.pop();
  return out;
}

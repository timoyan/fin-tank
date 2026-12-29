/** 投資簿資本事件類型顯示 */
export function capitalKindLabel(kind: string): string {
  if (kind === "contribute") return "增資";
  if (kind === "withdraw") return "減資";
  return "獲利";
}

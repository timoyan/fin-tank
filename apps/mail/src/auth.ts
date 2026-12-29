export function requireBearer(
  request: Request,
  secret: string | undefined,
): boolean {
  const expected = (secret || "").trim();
  if (!expected) return false;
  const header = request.headers.get("Authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) return false;
  return match[1].trim() === expected;
}

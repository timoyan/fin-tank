/** PKCE S256 helpers (OAuth 2.1 public clients) */

function bytesToBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (let i = 0; i < arr.length; i++) {
    const byte = arr[i];
    if (byte === undefined) continue;
    binary += String.fromCharCode(byte);
  }
  const b64 =
    typeof btoa === "function"
      ? btoa(binary)
      : Buffer.from(arr).toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

/** SHA-256(code_verifier) as base64url (no padding) */
export async function pkceChallengeS256(codeVerifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(codeVerifier),
  );
  return bytesToBase64Url(digest);
}

export async function verifyPkceS256(
  codeVerifier: string,
  codeChallenge: string,
): Promise<boolean> {
  if (!codeVerifier || !codeChallenge) return false;
  const expected = await pkceChallengeS256(codeVerifier);
  if (expected.length !== codeChallenge.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ codeChallenge.charCodeAt(i);
  }
  return diff === 0;
}

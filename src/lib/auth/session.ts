// Stateless signed session tokens. Web Crypto only, so it runs in any runtime (proxy included).
// Token format: v1.<expiry unix seconds>.<base64url HMAC-SHA256 of "v1.<expiry>">

export const SESSION_COOKIE = "bd27_session";
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmac(message: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

function equalBytes(a: Uint8Array, b: Uint8Array) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ (b[i] ?? 0);
  return diff === 0;
}

/** Compare two strings without leaking where (or whether by length) they differ. */
export async function constantTimeEqual(a: string, b: string) {
  const [da, db] = await Promise.all(
    [a, b].map(async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(s)))),
  );
  return equalBytes(da, db);
}

export async function signSession(secret: string, now = Date.now()) {
  const payload = `v1.${Math.floor(now / 1000) + SESSION_TTL_SECONDS}`;
  return `${payload}.${toBase64Url(await hmac(payload, secret))}`;
}

export async function verifySession(token: string | null | undefined, secret: string, now = Date.now()) {
  const match = /^(v1\.(\d{1,12}))\.([A-Za-z0-9_-]{43})$/.exec(token ?? "");
  if (!match) return false;
  const [, payload, expiry, signature] = match;
  const expected = toBase64Url(await hmac(payload, secret));
  if (!equalBytes(encoder.encode(signature), encoder.encode(expected))) return false;
  return Number(expiry) * 1000 > now;
}

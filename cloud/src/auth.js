// Who is calling. A tester signs in with Apple once; the App sends Apple's identity token here, and gets back
// our own session token (signed with SESSION_SECRET) that it then sends with every AI call. Live transcription
// also gets a short-lived ticket, because a WebSocket cannot carry an Authorization header.

const enc = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4)), c => c.charCodeAt(0));

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}
/** Constant-time comparison of two strings. */
export function same(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** `kind.userId.expires.signature`, where kind is s (session, 180 days) or t (live ticket, 2 minutes). */
export async function issue(secret, kind, userId, seconds) {
  const body = `${kind}.${b64url(enc.encode(userId))}.${Math.floor(Date.now() / 1000) + seconds}`;
  return `${body}.${await hmac(secret, body)}`;
}
/** The user id inside a valid, unexpired token of this kind, else null. */
export async function check(secret, kind, token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 4 || parts[0] !== kind) return null;
  const body = parts.slice(0, 3).join('.');
  if (!same(parts[3], await hmac(secret, body))) return null;
  if (Number(parts[2]) < Date.now() / 1000) return null;
  try { return new TextDecoder().decode(fromB64url(parts[1])); } catch { return null; }
}
export const SESSION_SECONDS = 180 * 24 * 3600;
export const TICKET_SECONDS = 120;

let appleKeys = null, appleKeysAt = 0;
async function appleKey(kid, fetchImpl) {
  if (!appleKeys || Date.now() - appleKeysAt > 6 * 3600 * 1000 || !appleKeys.some(k => k.kid === kid)) {
    const res = await fetchImpl('https://appleid.apple.com/auth/keys');
    if (!res.ok) throw new Error('暂时连不上 Apple 登录服务，请稍后再试。');
    appleKeys = (await res.json()).keys || [];
    appleKeysAt = Date.now();
  }
  const jwk = appleKeys.find(k => k.kid === kid);
  if (!jwk) throw new Error('Apple 登录凭证无法验证。');
  return crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
}

/** Checks Apple's identity token (signature, issuer, audience, expiry) and returns { id, email }. */
export async function verifyApple(token, audience, fetchImpl = fetch) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('Apple 登录凭证格式不对。');
  const header = JSON.parse(new TextDecoder().decode(fromB64url(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(fromB64url(parts[1])));
  if (header.alg !== 'RS256') throw new Error('Apple 登录凭证无法验证。');
  const key = await appleKey(header.kid, fetchImpl);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromB64url(parts[2]), enc.encode(`${parts[0]}.${parts[1]}`));
  if (!ok || claims.iss !== 'https://appleid.apple.com' || claims.aud !== audience) throw new Error('Apple 登录凭证无法验证。');
  if (!(Number(claims.exp) > Date.now() / 1000)) throw new Error('Apple 登录已过期，请重新登录。');
  if (typeof claims.sub !== 'string' || !claims.sub) throw new Error('Apple 登录凭证无法验证。');
  return { id: `apple:${claims.sub}`, email: [true, 'true'].includes(claims.email_verified) && typeof claims.email === 'string' ? claims.email.slice(0, 200) : '' };
}

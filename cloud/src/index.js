// BoomVoy AI 中转 (Cloudflare Worker). The App calls this instead of OpenAI / Google Places, with a session token from Apple
// (iCloud) sign-in. Each AI call is checked against the account's free allowance and the monthly cap, sent to
// OpenAI with the one key kept here, and its cost written to the Ledger. Nothing else in the App needs this:
// without signing in, or once the allowance is used, every non-AI feature keeps working. /admin shows the books.
import { Ledger } from './ledger.js';
import { issue, check, same, verifyApple, SESSION_SECONDS } from './auth.js';
import { chatCost, modelAllowed } from './pricing.js';
import { ADMIN_PAGE } from './admin.js';
import { validateChatRequest, validateRecommendationRequest, chatProviderBody, recommendationProviderBody, normalizeRecommendations,
  validateDecisionRequest, googleFieldMask, googleSearchBody, googleSearchResult, GOOGLE_SEARCH_URL } from '../../server/decision-server.mjs';

export { Ledger };

const REASONS = {
  'used-up': { zh: '免费 AI 额度用完了。行程、地图、清单这些照常能用。', en: 'Your free AI credit is used up. Trips, maps and lists all keep working.' },
  paused: { zh: '这个月的 AI 名额用完了，下个月恢复。其他功能照常能用。', en: 'This month’s AI budget is used up; it resets next month. Everything else keeps working.' },
  disabled: { zh: '这个账号的 AI 功能已停用。', en: 'AI is turned off for this account.' },
  'signed-out': { zh: '先用 Apple 登录（我 → 账号和 AI 额度），就能用 AI 啦。', en: 'Sign in with Apple (Me → Account & AI credit) to use AI.' },
};
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept-Language',
  'Access-Control-Max-Age': '86400',
};
const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS },
});
const lang = request => /^en/i.test(request.headers.get('Accept-Language') || '') ? 'en' : 'zh';
const fail = (request, status, code, reason, message) => json({ error: { code, reason, message: message || REASONS[reason]?.[lang(request)] || code } }, status);
const ledger = env => env.LEDGER.get(env.LEDGER.idFromName('ledger'));
const bearer = request => (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');

/** The signed-in account allowed to spend now: { id } or an error Response. */
async function payer(request, env) {
  const id = await check(env.SESSION_SECRET, 's', bearer(request));
  if (!id) return { error: fail(request, 401, 'signed_out', 'signed-out') };
  const status = await ledger(env).status(id);
  if (!status.ok) return { error: fail(request, status.reason === 'signed-out' ? 401 : 402, 'boomvoy_quota', status.reason || 'used-up') };
  return { id, tier: status.tier };
}

async function openai(env, body) {
  return fetch(new URL('/v1/chat/completions', env.OPENAI_BASE), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.OPENAI_API_KEY}` },
    body: JSON.stringify(body),
  });
}

/** Boomi chat and day recommendations: validate with the same rules as the local server, call, charge. */
const modelFor = (env, tier) => (tier === 'normal' ? env.MODEL_NORMAL : env.MODEL_LOW) || 'gpt-4o-mini';

async function aiCall(request, env, ctx, id, kind, tier) {
  let data;
  try { data = await request.json(); } catch { return fail(request, 400, 'bad_request', null, 'invalid json'); }
  let input, body;
  try {
    const model = modelFor(env, tier);
    if (!modelAllowed(model)) return fail(request, 500, 'model', null, 'model has no price');
    if (kind === 'chat') { input = validateChatRequest(data); body = chatProviderBody(input, model); }
    else { input = validateRecommendationRequest(data); body = recommendationProviderBody(input, model); }
  } catch (e) { return fail(request, 400, 'bad_request', null, e?.message || 'invalid request'); }
  const res = await openai(env, body);
  const result = await res.json().catch(() => ({}));
  if (!res.ok) return fail(request, 502, 'provider_unavailable', null, 'AI service is busy, try again soon');
  ctx.waitUntil(ledger(env).charge(id, kind, result.model || body.model, chatCost(result.model || body.model, result.usage)));
  try {
    if (kind === 'chat') {
      const text = String(result.choices?.[0]?.message?.content || '').trim();
      if (!text) throw new Error('empty');
      return json({ text });
    }
    return json({ suggestions: normalizeRecommendations(result, input) });
  } catch { return fail(request, 502, 'provider_response', null, 'AI answer could not be read'); }
}

/** Live hotel / restaurant search (Google Places Text Search), same request and mapping as the local server.
 * Each search costs a fixed PLACES_COST (US$) from the account's credit. Without GOOGLE_PLACES_API_KEY: 503. */
async function placesSearch(request, env, id) {
  if (!env.GOOGLE_PLACES_API_KEY) return fail(request, 503, 'provider_not_configured');
  let input;
  try {
    input = validateDecisionRequest(await request.json());
  } catch {
    return fail(request, 400, 'bad_request');
  }
  const books = ledger(env);
  const hold = await books.reserveSearch(id);
  if (!hold.token) return fail(request, 402, 'boomvoy_quota', hold.reason);

  const p = input.preferences;
  let result;
  try {
    const res = await fetch(GOOGLE_SEARCH_URL, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': env.GOOGLE_PLACES_API_KEY, 'X-Goog-FieldMask': googleFieldMask(p) },
      body: JSON.stringify(googleSearchBody(p, input.locale)),
    });
    if (!res.ok) throw new Error('places');
    result = googleSearchResult(await res.json(), p, new Date().toISOString());
  } catch {
    await books.finishSearch(hold.token, false);
    return fail(request, 502, 'provider_unavailable');
  }
  await books.finishSearch(hold.token, true);
  return json(result);
}

// ---------- 后台 ----------
async function admin(request, env, path) {
  if (path === '/admin') return new Response(ADMIN_PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
  if (!env.ADMIN_TOKEN || !same(bearer(request), env.ADMIN_TOKEN)) return fail(request, 401, 'admin', null, '后台密码不对。');
  const books = ledger(env);
  try {
    if (request.method === 'GET' && path === '/admin/api') return json(await books.overview());
    // 自检: one tiny call with the server's OpenAI key (charged to no one).
    if (request.method === 'GET' && path === '/admin/api/selftest') {
      const { tier } = await books.overview();
      const res = await openai(env, { model: modelFor(env, tier), max_tokens: 5, messages: [{ role: 'user', content: 'Reply with the single word OK.' }] });
      const data = await res.json().catch(() => ({}));
      return json({ ok: res.ok, status: res.status, model: data.model, live: true, error: data.error?.message || null });
    }
    const data = await request.json();
    if (path === '/admin/api/limits') return json(await books.setLimits(data));
    if (path === '/admin/api/user') return json(await books.setUser(String(data.id || ''), data));
  } catch (e) { return fail(request, 400, 'admin', null, e.message || '没改成。'); }
  return fail(request, 404, 'not_found', null, '没有这个地址。');
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), path = url.pathname;
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (path === '/admin' || path.startsWith('/admin/')) return admin(request, env, path);
    if (request.method === 'GET' && path === '/') return new Response('BoomVoy AI', { headers: CORS });

    if (request.method === 'POST' && path === '/auth/apple') {
      try {
        const { identityToken } = await request.json();
        const who = await verifyApple(identityToken, env.APPLE_AUDIENCE);
        const status = await ledger(env).signIn(who.id, who.email);
        return json({ token: await issue(env.SESSION_SECRET, 's', who.id, SESSION_SECONDS), status });
      } catch (e) { return fail(request, 401, 'apple', null, e.message || 'Apple 登录没成功。'); }
    }
    // Local testing only (`wrangler dev` with DEV_LOGIN=1 in .dev.vars): sign in as any id.
    if (request.method === 'POST' && path === '/auth/dev' && env.DEV_LOGIN === '1') {
      const { id } = await request.json();
      const status = await ledger(env).signIn(`dev:${id}`, '');
      return json({ token: await issue(env.SESSION_SECRET, 's', `dev:${id}`, SESSION_SECONDS), status });
    }
    if (request.method === 'GET' && path === '/me') {
      const id = await check(env.SESSION_SECRET, 's', bearer(request));
      if (!id) return fail(request, 401, 'signed_out', 'signed-out');
      const status = await ledger(env).status(id);
      return json({ ...status, message: status.ok ? '' : REASONS[status.reason]?.[lang(request)] || '' });
    }

    const kind = path === '/api/ai/chat' ? 'chat' : path === '/api/recommendations/day' ? 'recommendation' : path === '/api/decisions/search' ? 'places' : null;
    if (request.method !== 'POST' || !kind) return fail(request, 404, 'not_found', null, 'not found');
    const who = await payer(request, env);
    if (who.error) return who.error;
    if (kind === 'places') return placesSearch(request, env, who.id);
    return aiCall(request, env, ctx, who.id, kind, who.tier);
  },
};

/**
 * BoomVoy AI 中转 (cloud/): outside local development the App's AI calls (Boomi chat, day recommendations, live
 * hotel/restaurant search) go to
 * the Cloudflare Worker with an Apple (iCloud) sign-in session. Each account gets a free AI credit; when it is not
 * signed in or the credit is used up, only the AI answers say so: every other feature works without an account.
 */
export const CLOUD_AI_URL = (import.meta.env?.VITE_BOOMVOY_CLOUD_URL as string | undefined) || 'https://boomvoy-ai.pawnote-app.workers.dev'
const SESSION_KEY = 'boomvoy-ai-session'
const AI_PATHS = ['/api/ai/chat', '/api/recommendations/day', '/api/decisions/search']

export type CloudStatus = {
  ok: boolean
  reason?: 'used-up' | 'paused' | 'disabled' | 'signed-out' | null
  plan?: 'free' | 'member'
  used?: number
  allowance?: number
  remaining?: number | null
  message?: string
}

/** Thrown for an AI call the account may not make now; `message` is ready to show. */
export class CloudAiError extends Error {
  constructor(readonly reason: string, message: string) { super(message); this.name = 'CloudAiError' }
}

type AppleReply = { identityToken?: string; error?: string }
const native = globalThis as unknown as {
  webkit?: { messageHandlers?: { account?: { postMessage(message: object): void } } }
  xbCloud?: { apple(result: AppleReply): void }
}

const store = {
  get(): string { try { return localStorage.getItem(SESSION_KEY) || '' } catch { return '' } },
  set(token: string) { try { if (token) localStorage.setItem(SESSION_KEY, token); else localStorage.removeItem(SESSION_KEY) } catch { /* private mode */ } },
}
const listeners = new Set<() => void>()
export function onCloudChange(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }
const changed = () => listeners.forEach((listener) => listener())

export const cloudSignedIn = () => Boolean(store.get())
/** Sign in with Apple needs the iOS App (the native bridge); the web build can still use everything else. */
export const appleSignInAvailable = () => Boolean(native.webkit?.messageHandlers?.account)

/** Local development keeps using the local server (`npm run server`); everywhere else AI goes through the cloud. */
export function usesCloud(url: string) {
  const loc = globalThis.location
  if (!loc || !AI_PATHS.includes(url)) return false
  return loc.protocol === 'capacitor:' || !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(loc.hostname)
}

const lang = () => (globalThis.document?.documentElement.lang || '').startsWith('en') ? 'en' : 'zh'

let pending: Promise<CloudStatus> | undefined
export function signInWithApple(): Promise<CloudStatus> {
  if (pending) return pending
  pending = new Promise<AppleReply>((resolve, reject) => {
    if (!appleSignInAvailable()) { reject(new Error('apple-unavailable')); return }
    const timer = setTimeout(() => reject(new Error('timeout')), 120_000)
    native.xbCloud = { apple(result) { clearTimeout(timer); resolve(result) } }
    native.webkit!.messageHandlers!.account!.postMessage({ type: 'signIn' })
  }).then(async (result) => {
    if (!result.identityToken) throw new Error(result.error || 'cancelled')
    const response = await fetch(`${CLOUD_AI_URL}/auth/apple`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identityToken: result.identityToken }),
    })
    const data = await response.json().catch(() => ({})) as { token?: string; status?: CloudStatus; error?: { message?: string } }
    if (!response.ok || !data.token) throw new Error(data.error?.message || 'apple')
    store.set(data.token)
    changed()
    return data.status || { ok: true }
  }).finally(() => { pending = undefined })
  return pending
}

export function signOutCloud() { store.set(''); changed() }

/** The account's credit, for the card in 我. */
export async function cloudStatus(): Promise<CloudStatus> {
  const token = store.get()
  if (!token) return { ok: false, reason: 'signed-out' }
  const response = await fetch(`${CLOUD_AI_URL}/me`, { headers: { Authorization: `Bearer ${token}`, 'Accept-Language': lang() } })
  const data = await response.json().catch(() => ({})) as CloudStatus
  if (response.status === 401) { store.set(''); changed(); return { ok: false, reason: 'signed-out' } }
  if (!response.ok) throw new Error(`cloud ${response.status}`)
  return data
}

/** `fetch` for the App's AI endpoints: local server in development, otherwise the cloud with the sign-in session. */
export async function aiFetch(url: string, init: RequestInit): Promise<Response> {
  if (!usesCloud(url)) return fetch(url, init)
  const token = store.get()
  if (!token) throw new CloudAiError('signed-out', lang() === 'en' ? 'Sign in with Apple in Me → Account & AI credit to use AI (you get a free trial credit).' : '在「我 → 账号和 AI 额度」用 Apple 登录就能用 AI 啦，新账号送免费试用额度。')
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${token}`)
  headers.set('Accept-Language', lang())
  const { credentials: _credentials, ...rest } = init
  const response = await fetch(CLOUD_AI_URL + url, { ...rest, headers })
  if (response.status === 401 || response.status === 402) {
    const data = await response.json().catch(() => ({})) as { error?: { reason?: string; message?: string } }
    if (response.status === 401) { store.set(''); changed() }
    else changed()
    throw new CloudAiError(data.error?.reason || (response.status === 401 ? 'signed-out' : 'used-up'), data.error?.message || 'AI')
  }
  if (response.ok) changed()
  return response
}

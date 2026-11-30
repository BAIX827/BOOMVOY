import { useEffect, useRef, useState } from 'react'
import { RequestCache } from './requestCache'

type Rate = { rate: number; date: string }
const rateCache = new RequestCache<Rate>({ ttlMs: 6 * 60 * 60 * 1000, maxEntries: 60 })

function clean(rate: number) {
  return Number(rate.toPrecision(6))
}

/** Today's rate from one unit of `from` to `to`: Frankfurter (ECB) first, open.er-api for currencies the ECB does not publish. */
export function fetchRate(from: string, to: string): Promise<Rate> {
  const a = from.trim().toUpperCase()
  const b = to.trim().toUpperCase()
  return rateCache.getOrCreate(`${a}>${b}`, async () => {
    try {
      const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(a)}&symbols=${encodeURIComponent(b)}`)
      if (res.ok) {
        const data = await res.json()
        const rate = Number(data?.rates?.[b])
        if (rate > 0) return { rate: clean(rate), date: String(data.date || '') }
      }
    } catch { /* try the second source */ }
    const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(a)}`)
    if (!res.ok) throw new Error(`Rate API ${res.status}`)
    const data = await res.json()
    const rate = Number(data?.rates?.[b])
    if (!(rate > 0)) throw new Error('Rate missing')
    const date = typeof data.time_last_update_utc === 'string' ? new Date(data.time_last_update_utc).toISOString().slice(0, 10) : ''
    return { rate: clean(rate), date }
  })
}

export type AutoRateState = { status: 'idle' | 'loading' | 'auto' | 'failed'; date?: string }

/**
 * Fills an empty exchange-rate field with today's rate. A rate the user typed is never replaced;
 * a rate we filled is refreshed when the currency changes.
 */
export function useAutoRate(needsRate: boolean, from: string, to: string, rate: string, setRate: (value: string) => void): AutoRateState {
  const [state, setState] = useState<AutoRateState>({ status: 'idle' })
  const filled = useRef<string | null>(null)
  useEffect(() => {
    if (!needsRate || !/^[A-Za-z]{3}$/.test(from.trim()) || !/^[A-Za-z]{3}$/.test(to.trim())) return
    const ours = filled.current !== null && rate === filled.current
    if (rate.trim() && !ours) return
    let live = true
    setState({ status: 'loading' })
    fetchRate(from, to)
      .then((hit) => {
        if (!live) return
        filled.current = String(hit.rate)
        setRate(filled.current)
        setState({ status: 'auto', date: hit.date })
      })
      .catch(() => { if (live) setState({ status: 'failed' }) })
    return () => { live = false }
  }, [needsRate, from, to]) // eslint-disable-line react-hooks/exhaustive-deps
  if (filled.current !== null && rate !== filled.current && state.status === 'auto') return { status: 'idle' }
  return needsRate ? state : { status: 'idle' }
}

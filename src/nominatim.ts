// Nominatim's usage policy allows about one request per second. Every geocoding call in the App
// goes through this queue, so a day of suggestions or a burst of searches never trips the limit.
let gapMs = 1100
let nextSlot = 0

/** Tests run without the delay. */
export function setNominatimGap(ms: number) { gapMs = ms; nextSlot = 0 }

export function nominatimSlot(signal?: AbortSignal): Promise<void> {
  const now = Date.now()
  const at = Math.max(now, nextSlot)
  nextSlot = at + gapMs
  const wait = at - now
  if (wait <= 0) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve() }, wait)
    const onAbort = () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')) }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export async function nominatimFetch(url: string, signal?: AbortSignal): Promise<Response> {
  await nominatimSlot(signal)
  return fetch(url, { headers: { Accept: 'application/json' }, signal })
}

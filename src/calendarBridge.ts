import type { CalItem } from './tripCalendar'

/**
 * Writes calendar events / reminders. In the iOS App: the native `calendar` handler (TripCalendar in
 * ios/App/App/AppDelegate.swift) adds them with EventKit to a "BoomVoy" calendar / list, replacing what it added
 * for the same trip before (matched by the #boomvoy-<trip> tag in the notes). Elsewhere: an .ics file.
 */
type NativeReply = { ok: boolean; added?: number; removed?: number; error?: string }
const native = globalThis as unknown as {
  webkit?: { messageHandlers?: { calendar?: { postMessage(message: object): void } } }
  xbCalendar?: { done(result: NativeReply): void }
}

export const nativeCalendar = () => Boolean(native.webkit?.messageHandlers?.calendar)

let busy: Promise<NativeReply> | undefined
export function addNative(kind: 'events' | 'reminders', tag: string, listName: string, items: CalItem[], selectedDate?: string): Promise<NativeReply> {
  if (busy) return busy
  busy = new Promise<NativeReply>((resolve, reject) => {
    if (!nativeCalendar()) { reject(new Error('unavailable')); return }
    const timer = setTimeout(() => resolve({ ok: false, error: 'timeout' }), 120_000)
    native.xbCalendar = { done(result) { clearTimeout(timer); resolve(result) } }
    native.webkit!.messageHandlers!.calendar!.postMessage({ type: 'add', kind, tag, listName, items, selectedDate })
  }).finally(() => { busy = undefined })
  return busy
}

/** Saves the .ics: the share sheet where files can be shared (iPhone → Calendar), else a download. */
export async function saveIcs(text: string, fileName: string) {
  const file = new File([text], fileName, { type: 'text/calendar' })
  const nav = globalThis.navigator as Navigator & { canShare?: (data: ShareData) => boolean }
  if (nav?.canShare?.({ files: [file] }) && /iPhone|iPad|Android/i.test(nav.userAgent)) {
    try { await nav.share({ files: [file], title: fileName }); return 'shared' as const } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled' as const
    }
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded' as const
}

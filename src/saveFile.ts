import { Capacitor } from '@capacitor/core'

/** Hands a text file to the user. The iOS app cannot download from a link, so it opens the share sheet; browsers download. */
export async function saveFile(text: string, fileName: string, type: string) {
  const file = new File([text], fileName, { type })
  const nav = globalThis.navigator as Navigator & { canShare?: (data: ShareData) => boolean }
  if (nav?.canShare?.({ files: [file] }) && (Capacitor.isNativePlatform() || /iPhone|iPad|Android/i.test(nav.userAgent))) {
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

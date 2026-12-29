/** Opens the print panel: natively in the iOS app (WKWebView ignores window.print), else the browser's own. */
export function printPage(title: string) {
  const handler = (globalThis as unknown as { webkit?: { messageHandlers?: { print?: { postMessage(message: object): void } } } }).webkit?.messageHandlers?.print
  if (handler) handler.postMessage({ title })
  else window.print()
}

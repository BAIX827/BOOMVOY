// While the on-screen keyboard is up, the fixed bottom tab bar rode up on top of it and covered
// the field being typed into. Mark the document while a text field has focus so CSS can hide the bar.
const TEXT_INPUT = /^(text|search|email|url|tel|password|number|date|time|datetime-local|month)$/

function isTextField(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
  return target instanceof HTMLInputElement && TEXT_INPUT.test(target.type || 'text')
}

export function watchKeyboard() {
  const touch = window.matchMedia('(hover: none) and (pointer: coarse)')
  let timer: number | undefined
  document.addEventListener('focusin', (event) => {
    if (!touch.matches || !isTextField(event.target)) return
    window.clearTimeout(timer)
    document.documentElement.classList.add('kb-open')
  })
  document.addEventListener('focusout', () => {
    // Moving between two fields fires focusout then focusin; wait a beat so the bar does not flash.
    window.clearTimeout(timer)
    timer = window.setTimeout(() => { if (!isTextField(document.activeElement)) document.documentElement.classList.remove('kb-open') }, 120)
  })
}

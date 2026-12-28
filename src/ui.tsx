import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cls } from './lib'
import { useT } from './i18n'
import { useApp } from './store'

export function Modal({
  open,
  title,
  children,
  onClose,
  wide,
}: {
  open: boolean
  title: string
  children: ReactNode
  onClose: () => void
  wide?: boolean
}) {
  const { t } = useT()
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const viewport = useVisibleViewport(open)
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const oldOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const timer = window.setTimeout(() => {
      // Land on the first field so typing works at once; dialogs without fields start on their first control.
      const dialog = dialogRef.current
      ;(dialog?.querySelector<HTMLElement>('input:not([type="hidden"]), select, textarea') || dialog?.querySelector<HTMLElement>('button, a[href]'))?.focus()
    }, 0)
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]')]
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = oldOverflow
      previous?.focus()
    }
  }, [open])
  if (!open) return null
  // Portal out of page stacking contexts so the phone tab bar never covers the dialog's actions.
  return createPortal(
    // Sized to the visible viewport, so an on-screen keyboard shrinks the dialog instead of covering its buttons.
    <div className="fixed inset-x-0 top-0 z-50 flex items-end justify-center p-3 sm:items-center" style={viewport ? { top: viewport.top, height: viewport.height } : { bottom: 0 }}>
      <button className="absolute inset-0 bg-[color-mix(in_srgb,var(--ink)_35%,transparent)]" onClick={onClose} aria-label={t('ui.close')} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className={cls('paper relative z-10 max-h-[90%] w-full overflow-auto p-5', wide ? 'max-w-2xl' : 'max-w-md')}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <h3 id={titleId} className="display text-2xl">{title}</h3>
          <button className="btn-ghost btn px-3 py-1 text-sm" onClick={onClose}>
            {t('ui.close')}
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

/** The part of the page not hidden by the on-screen keyboard (iOS reports it through visualViewport). */
function useVisibleViewport(active: boolean) {
  const [box, setBox] = useState<{ top: number; height: number } | null>(null)
  useEffect(() => {
    const vv = window.visualViewport
    if (!active || !vv) return
    const update = () => {
      setBox({ top: vv.offsetTop, height: vv.height })
      // Keep the field being typed in on screen once the keyboard has taken its space.
      const focused = document.activeElement as HTMLElement | null
      if (focused && /^(INPUT|TEXTAREA|SELECT)$/.test(focused.tagName)) focused.scrollIntoView({ block: 'nearest' })
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [active])
  return box
}

export function Empty({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="paper px-6 py-12 text-center">
      <div className="display text-2xl">{title}</div>
      <p className="mx-auto mt-2 max-w-md text-sm" style={{ color: 'var(--muted)' }}>
        {text}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function CoverArt({ kind, title, polaroid }: { kind: string; title: string; polaroid?: boolean }) {
  const palettes: Record<string, string> = {
    tokyo: 'linear-gradient(145deg,#2b241d 0%,#8b4458 46%,#e8c36a 100%)',
    'ocean-road': 'linear-gradient(145deg,#1d2a1e 0%,#4f6f52 50%,#d5e0b8 100%)',
    bali: 'linear-gradient(145deg,#173445 0%,#3e8ebe 52%,#f3d2a8 100%)',
    cream: 'linear-gradient(145deg,#d989a0,#f3d9a4)',
    ocean: 'linear-gradient(145deg,#3e8ebe,#d5eef3)',
    forest: 'linear-gradient(145deg,#4f6f52,#dfe8c8)',
  }
  const shot = (
    <div
      className={cls('relative overflow-hidden', polaroid ? 'polaroid-shot' : '')}
      style={{
        background: palettes[kind] || palettes.cream,
        minHeight: polaroid ? undefined : 160,
      }}
    >
      <svg className="absolute inset-0 h-full w-full opacity-50" viewBox="0 0 400 200" preserveAspectRatio="none">
        <path d="M20 150 C 80 80, 140 170, 200 90 S 330 40, 390 110" fill="none" stroke="white" strokeWidth="3" />
        <circle cx="20" cy="150" r="6" fill="white" />
        <circle cx="200" cy="90" r="5" fill="white" />
        <circle cx="390" cy="110" r="6" fill="white" />
      </svg>
      {!polaroid && (
        <div className="absolute bottom-4 left-4 right-4 text-white">
          <div className="display text-3xl leading-none drop-shadow">{title}</div>
        </div>
      )}
    </div>
  )
  if (!polaroid) return shot
  return (
    <div className="polaroid">
      <span className="washi" aria-hidden />
      {shot}
      <div className="polaroid-caption">{title}</div>
    </div>
  )
}

export function toneBg(tone: string) {
  return tone === 'good'
      ? 'color-mix(in srgb, var(--good) 18%, white)'
      : tone === 'warn'
        ? 'color-mix(in srgb, var(--warn) 18%, white)'
        : tone === 'accent'
          ? 'var(--accent-soft)'
          : tone === 'info'
            ? 'color-mix(in srgb, var(--accent-2) 28%, white)'
            : 'var(--bg-2)'
}

export function Tone({ tone, children }: { tone: string; children: ReactNode }) {
  return (
    <span className="chip" style={{ background: toneBg(tone) }}>
      {children}
    </span>
  )
}

export function Progress({ value }: { value: number }) {
  return (
    <div className="k-bar k-bar-sm"><i style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>
  )
}

export function Label({ children }: { children: ReactNode }) {
  return (
    <div className="mb-1 text-xs font-medium uppercase tracking-[0.14em]" style={{ color: 'var(--muted)' }}>
      {children}
    </div>
  )
}

/** The only language control; rendered in Profile (「我」) settings. */
export function LangSwitch({ compact }: { compact?: boolean }) {
  const { locale, t } = useT()
  const setProfile = useApp((s) => s.setProfile)
  return (
    <div className="flex gap-1" role="group" aria-label={t('profile.language')}>
      {(['zh', 'en'] as const).map((id) => (
        <button
          key={id}
          className={locale === id ? 'btn' : 'btn btn-ghost'}
          style={compact ? { padding: '0.35rem 0.7rem', fontSize: 12 } : undefined}
          onClick={() => setProfile({ locale: id })}
        >
          {id === 'zh' ? t('profile.zh') : t('profile.en')}
        </button>
      ))}
    </div>
  )
}

export type PopMenuItem = { key: string; label: ReactNode; onSelect?: () => void; href?: string; active?: boolean; disabled?: boolean; danger?: boolean }

/** Small dropdown used to fold secondary actions (status choices, ··· menus) behind one button. */
export function PopMenu({ label, items, triggerClassName, triggerStyle, ariaLabel, disabled }: {
  label: ReactNode
  items: PopMenuItem[]
  triggerClassName?: string
  triggerStyle?: CSSProperties
  ariaLabel?: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [up, setUp] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  // Near the bottom of the screen the list would sit under the floating tab bar, so open it upwards there.
  useLayoutEffect(() => {
    if (!open || !rootRef.current || !listRef.current) { setUp(false); return }
    const trigger = rootRef.current.getBoundingClientRect()
    const height = listRef.current.offsetHeight + 12
    const nav = document.querySelector('.trip-bottom-nav')?.getBoundingClientRect()
    const floor = nav && nav.height > 0 ? nav.top : window.innerHeight
    setUp(trigger.bottom + height > floor && trigger.top - height > 0)
  }, [open])
  useEffect(() => {
    if (!open) return
    const onDown = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false) }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); rootRef.current?.querySelector('button')?.focus() } }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])
  return (
    <div className="pop-menu" ref={rootRef}>
      <button type="button" className={triggerClassName} style={triggerStyle} aria-label={ariaLabel} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined} disabled={disabled} onClick={() => setOpen((value) => !value)}>
        {label}
      </button>
      {open && (
        <div ref={listRef} className={cls('pop-menu-list', up && 'is-up')} role="menu" id={menuId}>
          {items.map((item) => item.href ? (
            <a key={item.key} role="menuitem" className="pop-menu-item" href={item.href} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>{item.label}</a>
          ) : (
            <button key={item.key} type="button" role={item.active === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={item.active} disabled={item.disabled} className={cls('pop-menu-item', item.active && 'is-active', item.danger && 'is-danger')} onClick={() => { setOpen(false); item.onSelect?.() }}>
              {item.label}{item.active ? <span aria-hidden="true">✓</span> : null}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

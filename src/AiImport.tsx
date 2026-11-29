import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, ChevronDown, ClipboardCopy, ClipboardPaste, Share2, Sparkles, Wand2 } from 'lucide-react'
import { useT } from './i18n'
import { formatDayLong, formatRange } from './lib'
import { parseItinerary, templatePrompt, type ParsedItinerary } from './itineraryImport'
import { createImportedTrip } from './importTrip'
import { TripBrief, briefText, emptyBrief, type Brief } from './TripBrief'
import { useApp } from './store'

/**
 * 粘贴 AI 行程 (docs/AI_TEMPLATE_IMPORT.md): ① copy the ready-made planning prompt (collapsed, one tap),
 * ② the user sends it to their own AI, ③ paste the reply back: it is recognised at once, previewed, created.
 */
export default function AiImport() {
  const { t, locale } = useT()
  const nav = useNavigate()
  const homeCity = useApp((s) => s.profile.homeCity)
  const [brief, setBrief] = useState<Brief>(() => emptyBrief(homeCity || ''))
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [text, setText] = useState('')
  const [parsed, setParsed] = useState<ParsedItinerary | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [hint, setHint] = useState('')
  const pasteRef = useRef<HTMLTextAreaElement>(null)
  const previewRef = useRef<HTMLElement>(null)
  const pasteCardRef = useRef<HTMLElement>(null)

  const prompt = useMemo(() => templatePrompt(locale, briefText(brief, t)), [locale, brief, t])
  const lines = prompt.split('\n').length
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  const step = parsed ? 3 : copied ? 2 : 1

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt)
    } catch {
      // Clipboard API blocked (iframe, old Safari): fall back to a selected textarea.
      const area = document.createElement('textarea')
      area.value = prompt
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      document.execCommand('copy')
      area.remove()
    }
    setCopied(true)
  }

  async function share() {
    try {
      await navigator.share({ text: prompt })
      setCopied(true)
    } catch { /* closed the share sheet */ }
  }

  function read(value = text) {
    if (!value.trim()) { setError(t('k.import.empty')); pasteRef.current?.focus(); return }
    const result = parseItinerary(value, { defaultTravellers: 1 })
    setError('')
    setHint('')
    setParsed(result)
    setName(result.name)
    requestAnimationFrame(() => previewRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
  }

  async function pasteFromClipboard() {
    try {
      const value = await navigator.clipboard.readText()
      if (!value.trim()) throw new Error('empty')
      setText(value)
      read(value)
    } catch {
      setHint(t('k.import.pasteDenied'))
      pasteRef.current?.focus()
    }
  }

  function create() {
    if (!parsed || !parsed.days.length) return
    const id = createImportedTrip({ ...parsed, name: name.trim() || parsed.name })
    nav(`/trip/${id}`)
  }

  const cities = parsed ? new Set(parsed.days.map((day) => day.city).filter(Boolean)).size : 0
  const stops = parsed ? parsed.days.reduce((sum, day) => sum + day.stops.length, 0) : 0
  const blocking = parsed?.warnings.some((w) => w.reason === 'no-days')
  const flow = [t('k.import.flow1'), t('k.import.flow2'), t('k.import.flow3')]

  return <div className="k-import">
    <ol className="k-flow" aria-label={t('k.import.flowLabel')}>
      {flow.map((label, i) => <li key={label} className={i + 1 < step ? 'done' : i + 1 === step ? 'now' : ''} aria-current={i + 1 === step ? 'step' : undefined}>
        <span className="k-flow-n" aria-hidden="true">{i + 1 < step ? <Check size={14} strokeWidth={3} /> : i + 1}</span>{label}
      </li>)}
    </ol>

    <section className="k-card k-prompt" aria-labelledby="import-prompt">
      <div className="k-prompt-head">
        <span className="k-prompt-icon" aria-hidden="true">🪄</span>
        <div><h2 id="import-prompt">{t('k.import.promptTitle')}</h2><p className="k-sub">{t('k.import.promptMeta', { n: lines })}</p></div>
      </div>
      <TripBrief value={brief} onChange={(next) => { setBrief(next); setCopied(false) }} />
      <div className={`k-prompt-body${open ? ' open' : ''}`}>
        <pre id="import-prompt-text" tabIndex={open ? 0 : -1}>{prompt}</pre>
        <button type="button" className="k-prompt-toggle" aria-expanded={open} aria-controls="import-prompt-text" onClick={() => setOpen((v) => !v)}>
          {open ? t('k.import.collapse') : t('k.import.expand')}<ChevronDown size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="k-prompt-actions">
        <button type="button" className={`btn k-prompt-copy${copied ? ' is-done' : ''}`} onClick={copy}>
          {copied ? <Check size={18} strokeWidth={3} aria-hidden="true" /> : <ClipboardCopy size={18} aria-hidden="true" />}{copied ? t('k.import.copied') : t('k.import.copy')}
        </button>
        {canShare && <button type="button" className="btn btn-ghost" onClick={share}><Share2 size={17} aria-hidden="true" />{t('k.import.share')}</button>}
      </div>
      <p className="k-prompt-note" role="status">{copied ? t('k.import.copiedHint') : t('k.import.promptHint')}</p>
    </section>

    <section ref={pasteCardRef} className={`k-card k-import-step k-paste${step === 2 ? ' is-next' : ''}`} aria-labelledby="import-paste">
      <h2 id="import-paste">{t('k.import.step2')}</h2>
      <button type="button" className="k-paste-btn" onClick={pasteFromClipboard}>
        <ClipboardPaste size={22} aria-hidden="true" /><span><b>{t('k.import.pasteBtn')}</b><small>{t('k.import.pasteHint')}</small></span>
      </button>
      {hint && <p className="k-prompt-note" role="status">{hint}</p>}
      <label className="k-import-label" htmlFor="import-paste-text">{t('k.import.pasteManual')}</label>
      <textarea id="import-paste-text" ref={pasteRef} className="field k-import-paste" rows={5} value={text} placeholder={t('k.import.pastePh')}
        onChange={(event) => { setText(event.target.value); setError('') }}
        onPaste={(event) => { const value = event.clipboardData.getData('text'); if (value.trim()) { event.preventDefault(); setText(value); read(value) } }}
        aria-describedby={error ? 'import-error' : undefined} />
      {error && <p id="import-error" className="k-import-error" role="alert">{error}</p>}
      {text.trim() && <button type="button" className="btn btn-soft" onClick={() => read()}><Wand2 size={17} aria-hidden="true" />{t('k.import.read')}</button>}
    </section>

    {parsed && <section ref={previewRef} className="k-card k-import-step k-import-preview" aria-labelledby="import-step3">
      <h2 id="import-step3">{t('k.import.step3')}</h2>
      <label className="k-import-label" htmlFor="import-name">{t('create.name')}</label>
      <input id="import-name" className="field" value={name} onChange={(event) => setName(event.target.value)} />
      <div className="k-chip-row">
        <span className="chip">📅 {formatRange(parsed.startDate, parsed.endDate, locale)}</span>
        <span className="chip">👫 {t('k.home.people', { n: parsed.travellers })}</span>
        <span className="chip on">{t('k.import.summary', { days: parsed.days.length, cities, stops })}</span>
      </div>

      {parsed.warnings.length > 0 && <div className="k-import-warn" role="status">
        <strong>⚠️ {t('k.import.warn.title', { n: parsed.warnings.length })}</strong>
        <ul>{parsed.warnings.map((w, i) => <li key={i}>{t(`k.import.warn.${w.reason}`, { line: w.line, text: w.text.length > 60 ? `${w.text.slice(0, 60)}…` : w.text })}</li>)}</ul>
      </div>}

      {parsed.days.length > 0 && <ol className="k-import-days">
        {parsed.days.map((day) => <li key={day.date} className="k-card-s">
          <div className="k-import-day-head"><strong>{t('k.day.title', { n: day.number, city: day.city || '—' })}</strong><span className="k-sub">{formatDayLong(day.date, locale)}</span></div>
          {day.stay && <p className="k-sub">🏨 {day.stay}</p>}
          {day.stops.length ? <ul className="k-import-stops">{day.stops.slice(0, 4).map((stop, i) => <li key={i}><span className="k-stop-time">{stop.time || '—'}</span> {stop.name}</li>)}{day.stops.length > 4 && <li className="k-sub">+{day.stops.length - 4}</li>}</ul> : <p className="k-sub">{t('k.import.noStops')}</p>}
        </li>)}
      </ol>}

      <div className="k-import-row">
        <button type="button" className="btn" disabled={blocking} onClick={create}><Sparkles size={17} aria-hidden="true" />{t('k.import.create')}</button>
        <button type="button" className="btn btn-ghost" onClick={() => { pasteCardRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); pasteRef.current?.focus({ preventScroll: true }) }}>{t('k.import.edit')}</button>
      </div>
    </section>}
  </div>
}

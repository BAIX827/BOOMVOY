import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ClipboardCopy, Sparkles, Wand2 } from 'lucide-react'
import { useT } from './i18n'
import { formatDayLong, formatRange } from './lib'
import { parseItinerary, templatePrompt, TEMPLATE_EN, TEMPLATE_ZH, type ParsedItinerary } from './itineraryImport'
import { createImportedTrip } from './importTrip'
import { BoomiSay } from './Cute'

/** 粘贴 AI 行程: copy the template prompt, paste the AI's reply, preview, create. */
export default function AiImport() {
  const { t, locale } = useT()
  const nav = useNavigate()
  const [wish, setWish] = useState('')
  const [copied, setCopied] = useState(false)
  const [text, setText] = useState('')
  const [parsed, setParsed] = useState<ParsedItinerary | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const pasteRef = useRef<HTMLTextAreaElement>(null)
  const previewRef = useRef<HTMLElement>(null)

  async function copy() {
    const prompt = templatePrompt(locale, wish.trim())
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

  function read() {
    if (!text.trim()) { setError(t('k.import.empty')); pasteRef.current?.focus(); return }
    const result = parseItinerary(text, { defaultTravellers: 1 })
    setError('')
    setParsed(result)
    setName(result.name)
    requestAnimationFrame(() => previewRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
  }

  function create() {
    if (!parsed || !parsed.days.length) return
    const id = createImportedTrip({ ...parsed, name: name.trim() || parsed.name })
    nav(`/trip/${id}`)
  }

  const cities = parsed ? new Set(parsed.days.map((day) => day.city).filter(Boolean)).size : 0
  const stops = parsed ? parsed.days.reduce((sum, day) => sum + day.stops.length, 0) : 0
  const blocking = parsed?.warnings.some((w) => w.reason === 'no-days')

  return <div className="k-import">
    <BoomiSay>{t('k.import.boomi')}</BoomiSay>

    <section className="k-card k-import-step" aria-labelledby="import-step1">
      <h2 id="import-step1">{t('k.import.step1')}</h2>
      <p className="k-sub">{t('k.import.step1Hint')}</p>
      <label className="k-import-label" htmlFor="import-wish">{t('k.import.wish')}</label>
      <textarea id="import-wish" className="field k-import-wish" rows={2} value={wish} placeholder={t('k.import.wishPh')} onChange={(event) => { setWish(event.target.value); setCopied(false) }} />
      <div className="k-import-row">
        <button type="button" className="btn" onClick={copy}><ClipboardCopy size={17} aria-hidden="true" />{t('k.import.copy')}</button>
        {copied && <span className="k-import-ok" role="status">✓ {t('k.import.copied')}</span>}
      </div>
      <details className="k-import-template"><summary>{t('k.import.showTemplate')}</summary><pre>{locale === 'en' ? TEMPLATE_EN : TEMPLATE_ZH}</pre></details>
    </section>

    <section className="k-card k-import-step" aria-labelledby="import-step2">
      <h2 id="import-step2">{t('k.import.step2')}</h2>
      <textarea ref={pasteRef} className="field k-import-paste" rows={9} value={text} placeholder={t('k.import.pastePh')} onChange={(event) => { setText(event.target.value); setError('') }} aria-describedby={error ? 'import-error' : undefined} />
      {error && <p id="import-error" className="k-import-error" role="alert">{error}</p>}
      <button type="button" className="btn btn-soft" onClick={read}><Wand2 size={17} aria-hidden="true" />{t('k.import.read')}</button>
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
        <button type="button" className="btn btn-ghost" onClick={() => pasteRef.current?.focus()}>{t('k.import.edit')}</button>
      </div>
    </section>}
  </div>
}

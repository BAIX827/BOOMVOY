import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { THEMES, TRANSPORT } from '../catalog'
import { useApp } from '../store'
import type { ThemeId, TransportMode } from '../types'
import { Label } from '../ui'
import { transportLabel, useT } from '../i18n'
import { eachDate, money, toISODate } from '../lib'
import { ThemePreview } from '../ThemeDecor'
import AiImport from '../AiImport'
import TemplatePicker from '../TemplatePicker'

const modes: TransportMode[] = ['self-drive', 'public', 'walking', 'taxi', 'cycling', 'mixed']

function futureDate(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return toISODate(date)
}

function splitDays(total: number, count: number) {
  if (!count) return []
  const base = Math.floor(total / count)
  const extra = total % count
  return Array.from({ length: count }, (_, i) => base + (i < extra ? 1 : 0))
}

export default function CreateTrip() {
  const createTrip = useApp((s) => s.createTrip)
  const profile = useApp((s) => s.profile)
  const nav = useNavigate()
  const { t } = useT()
  const [params, setParams] = useSearchParams()
  const [step, setStep] = useState(0)
  // Each step opens at its top; the long first step used to leave step 2 scrolled half way down.
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [step])
  const [name, setName] = useState('')
  const [origin, setOrigin] = useState(profile.homeCity)
  const [dest, setDest] = useState(() => (params.get('destination') || '').slice(0, 200))
  const [startDate, setStartDate] = useState(() => futureDate(30))
  const [endDate, setEndDate] = useState(() => futureDate(34))
  const [people, setPeople] = useState(2)
  const [members, setMembers] = useState('')
  const [budget, setBudget] = useState(3000)
  const [theme, setTheme] = useState<ThemeId>('cream')
  const [transport, setTransport] = useState<TransportMode[]>([])
  const [destinationDays, setDestinationDays] = useState<number[]>([])
  const [error, setError] = useState('')

  const destinations = dest
    .split(/[,，、;；>/→]/)
    .map((s) => s.trim())
    .filter(Boolean)
  const tripDates = useMemo(() => eachDate(startDate, endDate, 731), [startDate, endDate])
  // Fixing the form clears the message that asked for it.
  useEffect(() => { setError('') }, [dest, origin, startDate, endDate, people, members, budget])
  const memberNames = members.split(/[,，、;；]/).map((s) => s.trim()).filter(Boolean)

  useEffect(() => {
    setDestinationDays(splitDays(tripDates.length, destinations.length))
  }, [tripDates.length, destinations.join('|')])

  function toggleMode(m: TransportMode) {
    setTransport((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]))
  }

  function submit() {
    if (memberNames.length > people) { setError(t('members.tooMany', { named: memberNames.length })); setStep(2); return }
    const id = createTrip({
      name: name || (destinations.length > 1 ? `${destinations[0]} → ${destinations[destinations.length - 1]}` : destinations[0]) || t('create.untitled'),
      origin,
      destinations: destinations.length ? destinations : [origin],
      startDate,
      endDate,
      travellers: people,
      members: memberNames,
      budgetPerPerson: budget,
      homeCurrency: profile.homeCurrency,
      theme,
      transportModes: transport.length ? transport : ['mixed'],
      destinationDays,
    })
    nav(`/trip/${id}`)
  }

  function validate(currentStep: number) {
    if (currentStep === 2 && memberNames.length > people) return t('members.tooMany', { named: memberNames.length })
    if (currentStep === 0 && (!origin.trim() || destinations.length === 0)) return t('create.errorRoute')
    if (currentStep === 0 && destinations.length > 100) return t('create.errorLimits')
    if (currentStep === 1) {
      if (!startDate || !endDate || tripDates.length === 0) return t('create.errorDates')
      if (tripDates.length > 730) return t('create.errorLimits')
      if (tripDates.length < destinations.length) return t('create.errorTooManyCities')
      if (destinationDays.some((n) => !Number.isInteger(n) || n < 1)) return t('create.errorCityDays')
      if (destinationDays.reduce((sum, n) => sum + n, 0) !== tripDates.length) {
        return t('create.errorAllocation', { n: tripDates.length })
      }
    }
    if (currentStep === 2 && (!Number.isInteger(people) || people < 1 || people > 100
      || !Number.isFinite(budget) || budget < 0 || budget > 1_000_000_000_000 || memberNames.length > 100)) return t('create.errorPeopleBudget')
    return ''
  }

  function next() {
    const issue = validate(step)
    setError(issue)
    if (!issue) setStep((s) => s + 1)
  }

  const mode = params.get('mode') === 'ai' ? 'ai' : params.get('mode') === 'template' ? 'template' : 'self'
  const aiMode = mode === 'ai'
  const setMode = (value: 'self' | 'ai' | 'template') => setParams((prev) => { const next = new URLSearchParams(prev); if (value === 'self') next.delete('mode'); else next.set('mode', value); return next }, { replace: true })
  const modePicker = (
    <div className="k-create-modes" role="group" aria-label={t('create.title')}>
      {([['self', '🧳', 'k.import.mode.self', 'k.import.mode.selfHint'], ['ai', '🪄', 'k.import.mode.ai', 'k.import.mode.aiHint'], ['template', '📖', 'create.templates', 'create.templatesHint']] as const).map(([value, emoji, label, hint]) => (
        <button key={value} type="button" className={`k-card k-create-mode${mode === value ? ' is-on' : ''}`} aria-pressed={mode === value} onClick={() => setMode(value)}>
          <span className="k-create-emoji" aria-hidden="true">{emoji}</span><strong>{t(label)}</strong><small>{t(hint)}</small>
        </button>
      ))}
    </div>
  )

  if (mode === 'template') return (
    <div className="mx-auto max-w-2xl k-create">
      <h1 className="k-title">{t('create.title')}</h1>
      {modePicker}
      <TemplatePicker />
    </div>
  )

  if (aiMode) return (
    <div className="mx-auto max-w-2xl k-create">
      <h1 className="k-title">{t('create.title')}</h1>
      {modePicker}
      <AiImport />
    </div>
  )

  return (
    <div className="mx-auto max-w-2xl k-create">
      <h1 className="k-title">{t('create.title')}</h1>
      {modePicker}
      <p className="k-sub">
        {t('create.progress', { n: step + 1 })}
      </p>
      <div className="paper p-6" data-guide="create-form">
        {step === 0 && (
          <div className="space-y-4">
            <div>
              <Label>{t('create.name')}</Label>
              <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('notebook.tripExample')} />
            </div>
            <div>
              <Label>{t('create.origin')}</Label>
              <input className="field" value={origin} onChange={(e) => setOrigin(e.target.value)} />
            </div>
            <div>
              <Label>{t('create.dest')}</Label>
              <input
                className="field"
                value={dest}
                onChange={(e) => setDest(e.target.value)}
                placeholder={t('notebook.routeExample')}
              />
            </div>
          </div>
        )}
        {step === 1 && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>{t('create.start')}</Label>
                <input className="field" type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); if (e.target.value > endDate) setEndDate(e.target.value) }} />
              </div>
              <div>
                <Label>{t('create.end')}</Label>
                <input className="field" type="date" min={startDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>
            </div>
            {destinations.length > 0 && (
              <div>
                <Label>{t('create.cityDays')}</Label>
                <div className="space-y-2">
                  {destinations.map((city, i) => (
                    <label key={`${city}-${i}`} className="flex items-center justify-between gap-3 rounded-xl p-3" style={{ background: 'var(--bg-2)' }}>
                      <span className="font-medium">{city}</span>
                      <span className="flex items-center gap-2 text-sm">
                        <input
                          className="field !w-20"
                          type="number" inputMode="numeric"
                          min={1}
                          value={destinationDays[i] ?? 1}
                          onChange={(e) => setDestinationDays((days) => days.map((n, x) => (x === i ? Number(e.target.value) : n)))}
                        />
                        {t('create.daysUnit')}
                      </span>
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-xs" style={{ color: 'var(--muted)' }}>
                  {t('create.totalDays', { n: tripDates.length })}
                </p>
              </div>
            )}
          </div>
        )}
        {step === 2 && (
          <div className="space-y-4">
            <div>
              <Label>{t('create.people')}</Label>
              <input className="field" type="number" inputMode="decimal" min={1} max={100} step={1} value={people} onChange={(e) => setPeople(Number(e.target.value))} />
            </div>
            <div>
              <Label>{t('create.members')}</Label>
              <input className="field" value={members} onChange={(e) => setMembers(e.target.value)} placeholder={profile.name ? `${profile.name}, …` : 'Ari, Bo'} />
              {Number.isInteger(people) && people > memberNames.length && <p className="mt-2 text-xs" role="status">{t('members.createHint', { named: memberNames.length, total: people, missing: people - memberNames.length })}</p>}
            </div>
            <div>
              <Label>{t('create.budget', { currency: profile.homeCurrency })}</Label>
              <input className="field" type="number" inputMode="decimal" min={0} max={1_000_000_000_000} step="0.01" value={budget} onChange={(e) => setBudget(Number(e.target.value))} />
              {Number.isFinite(budget) && budget > 0 && Number.isInteger(people) && people > 0 && <p className="mt-2 text-xs" role="status" style={{ color: 'var(--muted)' }}>{t('create.budgetTotal', { money: money(budget * people, profile.homeCurrency), n: people })}</p>}
            </div>
          </div>
        )}
        {step === 3 && (
          <div className="space-y-6">
            <div>
              <Label>{t('create.modes')}</Label>
              <div className="mt-2 flex flex-wrap gap-2">
                {modes.map((m) => (
                  <button
                    key={m}
                    className={transport.includes(m) ? 'btn' : 'btn btn-ghost'}
                    onClick={() => toggleMode(m)}
                  >
                    {TRANSPORT[m].icon} {transportLabel(t, m)}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label>{t('create.theme')}</Label>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {(Object.keys(THEMES) as ThemeId[]).map((id) => (
                  <ThemePreview key={id} theme={id} selected={theme === id} onSelect={() => setTheme(id)} />
                ))}
              </div>
            </div>
          </div>
        )}
        {step === 1 && <div className="mt-6 border-t pt-4" style={{ borderColor: 'var(--line)' }}><button className="btn btn-ghost" onClick={() => { const issue = validate(0) || validate(1) || validate(2); setError(issue); if (!issue) submit() }}>{t('journey.quickCreate')}</button><p className="mt-2 text-xs" style={{ color: 'var(--muted)' }}>{t('journey.quickCreateHint')}</p></div>}
        {error && <p className="mt-4 text-sm" style={{ color: 'var(--warn)' }}>{error}</p>}
        <div className="mt-6 flex justify-between">
          <button className="btn btn-ghost" disabled={step === 0} onClick={() => { setError(''); setStep((s) => s - 1) }}>
            {t('create.prev')}
          </button>
          {step < 3 ? (
            <button className="btn" onClick={next}>
              {t('create.next')}
            </button>
          ) : (
            <button className="btn btn-accent" onClick={() => { const issue = validate(2); setError(issue); if (!issue) submit() }}>
              {t('create.go')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

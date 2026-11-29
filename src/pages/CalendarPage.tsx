import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { CalendarPlus, Check, ListChecks } from 'lucide-react'
import { useTrip } from '../store'
import { useT } from '../i18n'
import { formatDayLong } from '../lib'
import { calendarEvents, calendarTag, tripIcs, tripReminders, type CalItem } from '../tripCalendar'
import { addNative, nativeCalendar, saveIcs } from '../calendarBridge'

const ALARMS = [-1, 0, 15, 30, 60] as const

/** 日历和提醒: put the trip's stops into Calendar and its to-dos into Reminders (docs/CALENDAR.md). */
export default function CalendarPage() {
  const { id } = useParams()
  const trip = useTrip(id)
  const { t, locale } = useT()
  const [scope, setScope] = useState('all')
  const [alarm, setAlarm] = useState<number>(30)
  const [skip, setSkip] = useState<Set<string>>(new Set())
  const [status, setStatus] = useState<{ which: 'events' | 'reminders'; text: string; ok: boolean } | null>(null)
  const [busy, setBusy] = useState<'events' | 'reminders' | null>(null)
  const app = nativeCalendar()

  const events = useMemo(() => trip ? calendarEvents(trip, t, { scope, alarmMin: alarm < 0 ? undefined : alarm }) : { items: [], untimed: 0 }, [trip, t, scope, alarm])
  const reminders = useMemo(() => trip ? tripReminders(trip, t) : [], [trip, t])
  if (!trip) return null
  const tripNow = trip
  const pickedReminders = reminders.filter((item) => !skip.has(item.uid))
  const now = new Date()
  const ended = Boolean(trip.endDate) && trip.endDate < `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const fileName = (suffix: string) => `${tripNow.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'BoomVoy'}${suffix}.ics`

  async function add(which: 'events' | 'reminders') {
    const items: CalItem[] = which === 'events' ? events.items : pickedReminders
    if (!items.length || busy) return
    setBusy(which)
    setStatus(null)
    try {
      if (app) {
        const result = await addNative(which, calendarTag(tripNow.id), 'BoomVoy', items,
          which === 'events' && scope !== 'all' ? tripNow.days.find(day => day.id === scope)?.date : undefined)
        if (!result.ok) throw new Error(result.error || 'failed')
        setStatus({ which, ok: true, text: t(which === 'events' ? 'cal.addedEvents' : 'cal.addedReminders', { n: result.added ?? items.length }) })
      } else {
        // Without the App, reminders go into the calendar file as timed items with an alert.
        const list = which === 'events' ? items : items.map((item) => ({ ...item, title: `☑︎ ${item.title}`, durationMin: 15, alarmMin: 0 }))
        const how = await saveIcs(tripIcs(tripNow, list), fileName(which === 'events' ? '' : ` ${t('cal.remindersShort')}`))
        if (how !== 'cancelled') setStatus({ which, ok: true, text: t('cal.saved') })
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : ''
      setStatus({ which, ok: false, text: msg === 'denied' ? t(which === 'events' ? 'cal.deniedEvents' : 'cal.deniedReminders') : t('cal.failed') })
    } finally {
      setBusy(null)
    }
  }

  const alarmLabel = (n: number) => n < 0 ? t('cal.alarm.none') : n === 0 ? t('cal.alarm.atStart') : n >= 60 ? t('cal.alarm.hours', { n: n / 60 }) : t('cal.alarm.min', { n })
  const note = (which: 'events' | 'reminders') => status?.which === which
    ? <p className={`k-cal-status${status.ok ? ' ok' : ''}`} role="status">{status.ok && <Check size={15} strokeWidth={3} aria-hidden="true" />}{status.text}</p> : null

  return <div className="k-cal">
    <h1 className="k-title">{t('cal.title')}</h1>

    <section className="k-card k-cal-card" aria-labelledby="cal-events">
      <div className="k-cal-head"><span className="k-cal-icon bg-sky" aria-hidden="true">📅</span><div><h2 id="cal-events">{t('cal.events')}</h2><p className="k-sub">{t('cal.eventsHint')}</p></div></div>

      <label className="k-brief-q" htmlFor="cal-scope">{t('cal.scope')}</label>
      <select id="cal-scope" className="field" value={scope} onChange={(event) => setScope(event.target.value)}>
        <option value="all">{t('cal.scopeAll', { n: trip.days.length })}</option>
        {trip.days.map((day, i) => <option key={day.id} value={day.id}>{t('k.day.title', { n: i + 1, city: day.city || '—' })} · {formatDayLong(day.date, locale)}</option>)}
      </select>

      <span className="k-brief-q" id="cal-alarm">{t('cal.alarm')}</span>
      <div className="k-brief-chips" role="group" aria-labelledby="cal-alarm">
        {ALARMS.map((n) => <button key={n} type="button" className={`k-pick${alarm === n ? ' on' : ''}`} aria-pressed={alarm === n} onClick={() => setAlarm(n)}>{alarmLabel(n)}</button>)}
      </div>

      <p className="k-cal-count">{t('cal.eventsCount', { n: events.items.length })}{events.untimed ? t('cal.untimed', { n: events.untimed }) : ''}</p>
      <button type="button" className="btn k-cal-btn" disabled={!events.items.length || busy !== null} onClick={() => void add('events')}>
        <CalendarPlus size={18} aria-hidden="true" />{busy === 'events' ? t('cal.adding') : t(app ? 'cal.addEvents' : 'cal.saveEvents')}
      </button>
      {note('events')}
    </section>

    <section className="k-card k-cal-card" aria-labelledby="cal-reminders">
      <div className="k-cal-head"><span className="k-cal-icon bg-mint" aria-hidden="true">☑️</span><div><h2 id="cal-reminders">{t('cal.reminders')}</h2><p className="k-sub">{t('cal.remindersHint')}</p></div></div>
      {reminders.length ? <ul className="k-cal-list">
        {reminders.map((item) => {
          const on = !skip.has(item.uid)
          return <li key={item.uid}>
            <label className={`k-cal-item${on ? ' on' : ''}`}>
              <input type="checkbox" checked={on} onChange={() => setSkip((prev) => { const next = new Set(prev); if (next.has(item.uid)) next.delete(item.uid); else next.add(item.uid); return next })} />
              <span><b>{item.title}</b><small>{formatDayLong(item.date, locale)}{item.time ? ` ${item.time}` : ''}</small></span>
            </label>
          </li>
        })}
      </ul> : <p className="k-sub">{t(ended ? 'cal.ended' : 'cal.noReminders')}</p>}
      {reminders.length > 0 && <button type="button" className="btn k-cal-btn" disabled={!pickedReminders.length || busy !== null} onClick={() => void add('reminders')}>
        <ListChecks size={18} aria-hidden="true" />{busy === 'reminders' ? t('cal.adding') : t(app ? 'cal.addReminders' : 'cal.saveReminders', { n: pickedReminders.length })}
      </button>}
      {!app && reminders.length > 0 && <p className="k-sub">{t('cal.webReminders')}</p>}
      {note('reminders')}
    </section>
    {app && <p className="k-sub k-cal-foot">{t('cal.again')}</p>}
  </div>
}

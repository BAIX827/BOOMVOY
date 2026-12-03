import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTripContext } from '../useTripContext'
import { useApp, useTrip } from '../store'
import { WEATHER } from '../catalog'
import { formatDayLong, toISODate } from '../lib'
import { activePlaces, outdoorRatio, suggestedSwap, weatherAdvice } from '../domain'
import { Tone } from '../ui'
import { refreshTripWeather } from '../weather'
import { settingLabel, useT, weatherBlurb, weatherCompact } from '../i18n'

export default function Weather() {
  const { id } = useParams()
  const trip = useTrip(id)
  const { setActivePlan, replacePlaces, patchDaysWeather } = useApp()
  const { t, locale } = useT()
  const { day: selectedDay, selectDay, allDays, showAllDays, href } = useTripContext(trip)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!trip) return null
  const current = trip

  async function refresh() {
    setBusy(true)
    setError('')
    try {
      const r = await refreshTripWeather(current, true, locale)
      if (r) {
        patchDaysWeather(current.id, r.byKey, r.fetchedAt)
        if (r.failedCities.length) setError(t('wx.partial', { cities: r.failedCities.join(', ') }))
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t('wx.fail'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="display text-4xl">{t('wx.title')}</h1>
        <button className="btn" disabled={busy} onClick={refresh}>
          {busy ? t('wx.busy') : t('wx.refresh')}
        </button>
      </div>
      {error && (
        <p className="text-sm" style={{ color: 'var(--warn)' }}>
          {error}
        </p>
      )}
      {trip.weatherUpdatedAt && (
        <p className="text-xs" style={{ color: 'var(--muted)' }}>
          {t('wx.updated', { at: localStamp(trip.weatherUpdatedAt) })}
        </p>
      )}
      <div className="flex gap-2 overflow-x-auto pb-1"><button className={allDays ? 'btn text-sm' : 'btn btn-ghost text-sm'} onClick={showAllDays}>{t('map.all')}</button>{trip.days.map((day, index) => <button key={day.id} className={!allDays && selectedDay?.id === day.id ? 'btn text-sm whitespace-nowrap' : 'btn btn-ghost text-sm whitespace-nowrap'} onClick={() => selectDay(day.id)}>{t('ui.day', { n: index + 1 })} · {day.city}</button>)}</div>
      {trip.days.filter((day) => allDays || day.id === selectedDay?.id).map((d) => {
        const i = trip.days.findIndex((day) => day.id === d.id)
        const places = activePlaces(d)
        const advice = weatherAdvice(d, t)
        const swap = suggestedSwap(d)
        return (
          <article key={d.id} className="paper p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-sm" style={{ color: 'var(--muted)' }}>
                  {t('ui.day', { n: i + 1 })} · {formatDayLong(d.date, locale)}
                </div>
                <h2 className="display text-3xl">
                  {d.city} {d.weather.source === 'placeholder' ? '' : WEATHER[d.weather.condition].icon}
                </h2>
              </div>
              <div className="text-right">
                <div className="display text-2xl">
                  {d.weather.source === 'placeholder' ? '—' : `${d.weather.tMin} ~ ${d.weather.tMax}°C`}
                </div>
                <div className="text-sm">{weatherCompact(d.weather, t, false)}</div>
              </div>
            </div>
            {d.weather.source === 'placeholder' && <p className="mt-2 text-sm">{weatherBlurb(d.weather, t)}</p>}
            <Link className="btn btn-ghost mt-3 text-sm no-underline" to={href('plan', d.id)}>{t('journey.editDay')}</Link>
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              <span className="chip">{t('wx.plan', { plan: d.activePlan })}</span>
              <span className="chip">{t('wx.outdoor', { n: Math.round(outdoorRatio(places) * 100) })}</span>
              {places.map((p) => (
                <span className="chip" key={p.id}>
                  {p.time} {p.name} · {settingLabel(t, p.setting)}
                </span>
              ))}
            </div>
            {advice && (
              <div className="mt-4 rounded-2xl p-4" style={{ background: 'var(--accent-soft)' }}>
                <Tone tone={advice.level === 'warn' ? 'warn' : 'info'}>{advice.title}</Tone>
                <p className="mt-2 text-sm leading-6">{advice.text}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {advice.suggestSwitch && (
                    <button className="btn text-sm" onClick={() => setActivePlan(trip.id, d.id, 'B')}>
                      {t('wx.switchB')}
                    </button>
                  )}
                  <button className="btn btn-ghost text-sm" onClick={() => setActivePlan(trip.id, d.id, 'A')}>
                    {t('wx.keepA')}
                  </button>
                </div>
              </div>
            )}
            {swap && d.activePlan === 'A' && (
              <div className="mt-3 text-sm">
                <div className="font-medium">{t('wx.reorder')}</div>
                <ol className="mt-1">
                  {swap.map((p) => (
                    <li key={p.id}>
                      {p.time} {p.name} ({settingLabel(t, p.setting)})
                    </li>
                  ))}
                </ol>
                <button className="btn btn-soft mt-2 text-sm" onClick={() => replacePlaces(trip.id, d.id, 'A', swap)}>
                  {t('wx.apply')}
                </button>
              </div>
            )}
            {d.planB.length > 0 && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <PlanCol title={t('ui.planA')} items={d.planA.map((p) => p.name)} />
                <PlanCol title={t('ui.planB')} items={d.planB.map((p) => p.name)} />
              </div>
            )}
          </article>
        )
      })}
    </div>
  )
}

function PlanCol({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-2xl p-3" style={{ background: 'var(--bg-2)' }}>
      <div className="text-sm font-medium">{title}</div>
      <ul className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
        {items.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </div>
  )
}

/** Show a stored ISO timestamp in the traveller's local time (YYYY-MM-DD HH:mm). */
function localStamp(iso: string) {
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return iso.replace('T', ' ').slice(0, 16)
  return `${toISODate(date)} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

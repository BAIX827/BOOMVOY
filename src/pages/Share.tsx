import { useState } from 'react'
import { CalendarDays, Users } from 'lucide-react'
import { printPage } from '../printPage'
import { saveFile } from '../saveFile'
import { itineraryExport } from '../tripExport'
import { tripHref } from '../journey'
import { Link, useParams } from 'react-router-dom'
import { useTrip } from '../store'
import { ArtTile } from '../Cute'
import { formatRange, money } from '../lib'
import { TRANSPORT, WEATHER } from '../catalog'
import { activePlaces, cityRoute } from '../domain'
import { transportLabel, useT } from '../i18n'

export default function Share() {
  const { id } = useParams()
  const trip = useTrip(id)
  const { t, locale } = useT()
  const [status, setStatus] = useState('')
  if (!trip) return <div className="p-10">{t('share.notFound')}</div>

  const route = cityRoute(trip)

  async function exportTrip() {
    if (!trip) return
    const saved = await saveFile(JSON.stringify(itineraryExport(trip), null, 2), `boomvoy-trip-${trip.id}.json`, 'application/json')
    if (saved !== 'cancelled') setStatus(t('journey.exportDone'))
  }

  return (
    <div className={`share-page theme-${trip.theme} min-h-screen px-4 py-10`}>
      <div className="mx-auto max-w-2xl">
        <div className="share-controls flex items-center justify-between gap-3">
          <Link className="share-back" to={tripHref(trip.id)}>{t('share.back')}</Link>
          <div className="flex gap-2">
            <button className="btn btn-ghost" onClick={() => printPage(trip.name)}>{t('journey.printTrip')}</button>
            <button className="btn btn-accent" onClick={exportTrip}>{t('journey.exportTrip')}</button>
          </div>
        </div>
        <p className="share-controls k-sub mt-2 mb-5" role="status">{status || t('journey.shareHint')}</p>
        <article className="paper overflow-hidden">
          <div className={`k-feature share-cover cover-${trip.theme}`}>
            <ArtTile city={trip.destinations[0] || trip.origin} theme={trip.theme} tone="" className="k-feature-art" eager sizes="(max-width: 639px) 90vw, 640px" />
            <div className="k-card-s k-feature-info">
              <h1 className="k-feature-name">{trip.name}</h1>
              <div className="k-chip-row">
                <span className="chip"><CalendarDays size={13} aria-hidden="true" />{formatRange(trip.startDate, trip.endDate, locale)}</span>
                <span className="chip">🐾 {t('k.home.cities', { n: new Set(trip.destinations).size || 1 })}</span>
                <span className="chip"><Users size={13} aria-hidden="true" />{t('k.home.people', { n: trip.travellers })}</span>
              </div>
            </div>
          </div>
          <div className="p-6">
            <p className="text-lg">
              {trip.origin} → {trip.destinations.join(' → ')} → {trip.origin}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="chip">{t('share.perPerson', { money: money(trip.budgetPerPerson, trip.homeCurrency) })}</span>
              {trip.transportModes.map((m) => (
                <span className="chip" key={m}>
                  {TRANSPORT[m].icon} {transportLabel(t, m)}
                </span>
              ))}
            </div>
            {trip.notes && <p className="mt-4 text-sm leading-7">{trip.notes}</p>}
          </div>
        </article>

        <ol className="paper mt-5 p-6">
          <h2 className="display mb-4 text-3xl">{t('share.route')}</h2>
          {route.map((n) => (
            <li key={n.city + n.start} className="relative border-l pb-5 pl-5" style={{ borderColor: 'var(--line)' }}>
              <span className="absolute -left-[7px] top-1 h-3.5 w-3.5 rounded-full" style={{ background: n.color }} />
              <div className="display text-2xl">{n.city}</div>
              <div className="text-sm" style={{ color: 'var(--muted)' }}>
                {t('share.nights', { date: n.start.slice(5), n: n.nights })} {n.stay ? `· ${n.stay}` : ''}
                {n.weather ? ` · ${WEATHER[n.weather.condition].icon}` : ''}
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-5 space-y-3">
          {trip.days.map((d, i) => (
            <section key={d.id} className="paper p-5">
              <h3 className="display text-2xl">
                {t('ui.day', { n: i + 1 })} · {d.city}
              </h3>
              <ol className="mt-2 space-y-1 text-sm">
                {activePlaces(d).map((p) => (
                  <li key={p.id}>
                    <span style={{ color: 'var(--muted)' }}>{p.time || '—'}</span> {p.name}
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}

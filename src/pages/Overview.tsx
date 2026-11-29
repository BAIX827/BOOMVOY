import { Link, useParams } from 'react-router-dom'
import { ArrowRight, CalendarDays, Check, Map, Plus, Settings2, Users } from 'lucide-react'
import { useTrip } from '../store'
import { Progress, Tone } from '../ui'
import { KINDS, TRANSPORT, WEATHER } from '../catalog'
import { formatDay, formatRange, toISODate } from '../lib'
import { activePlaces, bookingProgress, cityRoute, itineraryProgress, weatherAdvice } from '../domain'
import { flightLinks, lookupAir, tripFlightPlan } from '../bookingLinks'
import type { Trip } from '../types'
import { kindLabel, transportLabel, useT, weatherCompact, type TFn } from '../i18n'
import { nextJourneyAction, tripHref } from '../journey'
import { stayCoverage } from '../stayCoverage'
import { useTripContext } from '../useTripContext'
import DestinationArt from '../DestinationArt'
import boomiAvatar from '../assets/boomi_icon.png'
import Notebook from '../Notebook'

export default function Overview() {
  const { id } = useParams()
  const trip = useTrip(id)
  const { t, locale } = useT()
  const { day, selectDay, href } = useTripContext(trip)
  if (!trip) return null
  const route = cityRoute(trip)
  const booking = bookingProgress(trip)
  const stays = stayCoverage(trip)
  const itinerary = itineraryProgress(trip)
  const next = nextJourneyAction(trip)
  const rainDay = trip.days.find((entry) => weatherAdvice(entry, t)?.suggestSwitch)
  const stops = day ? activePlaces(day) : []
  const hasFlight = trip.transportModes.includes('flight') || !!lookupAir(trip.origin) && !!lookupAir(trip.destinations[0]) && lookupAir(trip.origin)?.iata !== lookupAir(trip.destinations[0])?.iata && trip.transportModes.some((mode) => mode === 'public' || mode === 'mixed')

  const today = toISODate(new Date())
  const started = trip.startDate <= today
  const ended = trip.endDate < today
  const checked = trip.days.reduce((sum, entry) => sum + activePlaces(entry).filter((place) => place.checkedIn).length, 0)
  const totalStops = trip.days.reduce((sum, entry) => sum + activePlaces(entry).length, 0)
  const todayIndex = trip.days.findIndex((entry) => entry.date === today)
  const progress = ended ? 100 : started && todayIndex >= 0 ? Math.round(((todayIndex + 1) / trip.days.length) * 100) : 0
  const focusDate = started && !ended ? today : undefined
  const status = ended ? t('k.route.after', { checked }) : started ? t('k.route.progress', { n: todayIndex + 1, checked }) : t('k.route.before', { n: Math.max(0, Math.round((Date.parse(trip.startDate) - Date.parse(today)) / 86_400_000)), stops: totalStops })

  return <div className="field-overview k-overview">
    <header className="k-route-head">
      <div className="k-route-title-row">
        <h1 className="k-title">{t('k.route.title', { trip: trip.name })}</h1>
        <Link className="k-icon-btn no-underline" aria-label={t('journey.settings')} to={href('notes')}><Settings2 size={18} aria-hidden="true" /></Link>
      </div>
      <div className="k-route-meta k-sub"><span><CalendarDays size={14} aria-hidden="true" />{formatRange(trip.startDate, trip.endDate, locale)}</span><span><Users size={14} aria-hidden="true" />{t('overview.travellers', { n: trip.travellers })}</span></div>
      <div className="k-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label={status}><i style={{ width: `${Math.max(progress, 3)}%` }} /></div>
      <p className="k-sub">{status}</p>
    </header>
    <div className="field-overview-grid">
      <div className="field-overview-main">
        <section className="k-quest" aria-labelledby="route-heading">
          <h2 id="route-heading" className="sr-only">{t('overview.route')}</h2>
          {route.length === 0 ? <p className="k-card p-5">{t('notebook.noRoute')}</p> : <ol className="k-quest-list">
            {route.map((node, index) => {
              const start = trip.days.findIndex((entry) => entry.date === node.start)
              const end = trip.days.findIndex((entry) => entry.date === node.end)
              const here = !!focusDate && focusDate >= node.start && focusDate <= node.end
              const state = here ? 'now' : node.end < today ? 'past' : 'upcoming'
              const checkedIn = trip.days.slice(start, end + 1).some(entry => activePlaces(entry).some(place => place.checkedIn))
              const days = start === end ? t('k.route.day', { n: start + 1 }) : t('k.route.days', { from: start + 1, to: end + 1 })
              return <li key={`${node.city}-${node.start}`} className={`k-quest-node is-${state} ${index % 2 ? 'is-right' : 'is-left'}`}>
                {index > 0 && <svg className="k-quest-path" viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden="true"><path d={index % 2 ? 'M40 0 C 40 40, 160 20, 160 60' : 'M160 0 C 160 40, 40 20, 40 60'} /></svg>}
                <Link id={`route-stop-${index}`} className="k-quest-link" aria-current={here ? 'step' : undefined} to={tripHref(trip.id, 'plan', day && day.date >= node.start && day.date <= node.end ? day.id : trip.days[start]?.id)}>
                  <span className="k-card k-quest-art"><DestinationArt city={node.city} theme={trip.theme} sizes="(max-width: 639px) 60vw, 300px" eager={index < 2} /></span>
                  <span className="k-quest-label">{node.city}{checkedIn && <><span aria-hidden="true"> ✓</span><span className="sr-only"> · {t('plan.checkedIn')}</span></>}</span>
                  <small className="k-sub">{days}{here && ` · ${t('k.route.here')}`}{state === 'upcoming' && !checkedIn && ` · ${t('k.route.upcoming')}`}</small>
                </Link>
                {here && <img className="k-quest-boomi" src={boomiAvatar} alt="" width={48} height={48} />}
              </li>
            })}
          </ol>}
          <div className="route-footer"><span className="k-sub">{t('overview.depart')} · {trip.origin}</span><Link className="btn btn-ghost no-underline" to={href('map')}><Map size={17} />{t('k.route.map')}</Link></div>
        </section>
        <section className="field-next" aria-labelledby="next-action-title"><div><span className="notebook-caption">{t('journey.next')}</span><h2 id="next-action-title">{t(`journey.${next.kind}`, { n: next.count || 0 })}</h2></div><Link className="btn btn-ghost no-underline" to={tripHref(trip.id, next.section, next.day?.id)}>{t('journey.open')}<ArrowRight size={17} /></Link></section>
        <section className="paper field-day" aria-labelledby="day-heading">
          <div className="field-section-heading"><h2 id="day-heading" className="display"><span className="paper-highlight">{day ? `${formatDay(day.date, locale)} · ${day.city}` : t('journey.timeline')}</span></h2></div>
          {day && <div className="field-day-tools"><label><span className="sr-only">{t('notebook.dayLabel')}</span><select className="field" value={day.id} onChange={(event) => selectDay(event.target.value)}>{trip.days.map((entry) => <option value={entry.id} key={entry.id}>{formatDay(entry.date, locale)} · {entry.city}</option>)}</select></label><Link className="notebook-caption" to={href('weather')}>{weatherCompact(day.weather, t)}</Link></div>}
          {stops.length ? <ol className="field-timeline">{stops.map((place) => <li key={place.id}><span className={`timeline-dot ${place.checkedIn ? 'is-visited' : ''}`} aria-hidden="true">{place.checkedIn && <Check size={11} />}</span><Link to={tripHref(trip.id, 'plan', day?.id, place.id)}><time>{place.time || t('notebook.noTime')}</time><div><h3>{place.name}</h3>{place.notes && <p>{place.notes}</p>}</div><ArrowRight size={17} /></Link></li>)}</ol> : <p className="notebook-empty">{t('notebook.noStops')}</p>}
          {day && <Link className="btn btn-ghost no-underline" to={{ pathname: tripHref(trip.id, 'plan'), search: new URLSearchParams({ day: day.id, action: 'add' }).toString() }}><Plus size={18} />{t('notebook.addStop')}</Link>}
        </section>
        {rainDay && <Link to={tripHref(trip.id, 'weather', rainDay.id)} className="paper block p-5 no-underline" style={{ color: 'var(--ink)' }}><Tone tone="warn">{t('overview.weatherAlt')}</Tone><h2 className="display mt-2 text-xl">{t('overview.rain', { city: rainDay.city, icon: WEATHER[rainDay.weather.condition].icon, n: rainDay.weather.rainProb })}</h2><p className="notebook-caption mt-2">{weatherAdvice(rainDay, t)?.text}</p></Link>}
        {hasFlight && <FlightJump trip={trip} t={t} locale={locale} />}
        <section className="paper field-preparation" aria-label={t('overview.booking')}>
          <div className="field-section-heading"><h2 className="display">{t('overview.booking')}</h2><Link className="notebook-link" to={href('bookings')}>{t('overview.bookingHub')}<ArrowRight size={15} /></Link></div>
          <div className="mt-5 space-y-4">{booking.map((entry) => <div key={entry.kind}><div className="mb-2 flex justify-between gap-3 text-sm"><span>{KINDS[entry.kind].icon} {kindLabel(t, entry.kind)}</span><span>{entry.kind === 'hotel' ? stays.total ? t('stay.coverage', { done: stays.done, total: stays.total }) : t('stay.noNights') : entry.total ? `${entry.done}/${entry.total}` : '—'}</span></div><Progress value={entry.kind === 'hotel' ? stays.total ? stays.done / stays.total * 100 : 100 : entry.total ? entry.done / entry.total * 100 : 0} />{entry.kind === 'hotel' && stays.missing.length > 0 && <Link className="mt-2 block text-sm underline" to={tripHref(trip.id, 'bookings', trip.days.find((item) => item.date === stays.missing[0])?.id)}>{t('stay.missing', { dates: stays.missing.map((date) => date.slice(5)).join(' · ') })}</Link>}{entry.kind === 'hotel' && stays.undated.length > 0 && <p className="notebook-caption mt-2">{t('stay.review', { names: stays.undated.join(' · ') })}</p>}</div>)}</div>
          <Link className="notebook-link mt-5" to={href('plan')}>{t('overview.itinerary')} · {itinerary.done}/{itinerary.total}<ArrowRight size={15} /></Link>
        </section>
        <details className="paper p-5"><summary className="cursor-pointer font-medium">{t('overview.route')}</summary><ol className="mt-4 space-y-5">{route.map((node) => <li key={`${node.city}-${node.start}`}><Link className="display text-xl" to={tripHref(trip.id, 'plan', trip.days.find((entry) => entry.date === node.start)?.id)}>{node.city}</Link><p className="notebook-caption mt-1">{formatRange(node.start, node.end, locale)} · {TRANSPORT[node.mode].icon} {transportLabel(t, node.mode)}</p>{node.stay && <p className="mt-2 text-sm">{node.stay}</p>}{node.weather && <p className="notebook-caption mt-1">{weatherCompact(node.weather, t)}</p>}</li>)}</ol></details>
      </div>
      <aside className="field-notebook-aside"><Notebook trip={trip} compact /></aside>
    </div>
  </div>
}

function FlightJump({ trip, t, locale }: { trip: Trip; t: TFn; locale: 'zh' | 'en' }) {
  const plan = tripFlightPlan(trip, locale)
  const primary = flightLinks(plan.outbound.from, plan.outbound.to, plan.outbound.date, trip, undefined, locale)[0]
  const fromCode = lookupAir(plan.outbound.from)?.iata || plan.outbound.from
  const toCode = lookupAir(plan.outbound.to)?.iata || plan.outbound.to
  return <article className="pass"><div className="pass-body"><Link className="notebook-caption" to={`/trip/${trip.id}/bookings`}>{t('overview.bookingHub')} · {plan.label}</Link><div className="pass-codes mt-2"><span>{fromCode}</span><span className="pass-arrow">→</span><span>{toCode}</span></div>{primary && <a className="btn mt-4 no-underline" href={primary.href} target="_blank" rel="noreferrer">{t('overview.openX', { name: primary.name })}</a>}</div></article>
}

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Plus, Search, Users, X } from 'lucide-react'
import { useApp } from '../store'
import { formatRange, toISODate } from '../lib'
import { useT } from '../i18n'
import { ArtTile, BoomiSay, TONES } from '../Cute'
import type { Trip } from '../types'

type TripFilter = 'all' | 'upcoming' | 'past'

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

function tripStatus(trip: Trip, today: string) {
  return trip.endDate < today ? 'past' : trip.startDate <= today ? 'active' : 'upcoming'
}

export default function Home() {
  const trips = useApp((s) => s.trips).filter((trip) => !trip.template)
  const name = useApp((s) => s.profile.name)
  const { t, locale } = useT()
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [filter, setFilter] = useState<TripFilter>('all')
  const today = toISODate(new Date())
  const search = query.trim().toLocaleLowerCase()
  const visible = trips.filter((trip) => {
    const matchesStatus = filter === 'all' || (filter === 'upcoming' ? trip.endDate >= today : trip.endDate < today)
    return matchesStatus && (!search || [trip.name, trip.origin, ...trip.destinations].some((value) => value.toLocaleLowerCase().includes(search)))
  })
  const active = trips.find((trip) => tripStatus(trip, today) === 'active')
  const next = active || trips.filter((trip) => trip.startDate > today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0]
  const featured = visible.find((trip) => trip.id === next?.id) || visible[0]
  const rest = visible.filter((trip) => trip !== featured)
  const hi = name ? t('k.hi', { name }) : ''

  let line = t('k.home.empty')
  if (active) {
    const dayIndex = Math.max(0, active.days.findIndex((day) => day.date === today))
    line = t('k.home.during', { hi, trip: active.name, n: dayIndex + 1, city: active.days[dayIndex]?.city || active.destinations[0] || '' })
  } else if (next) {
    const packed = next.packing?.items.filter((item) => item.packedOut).length || 0
    line = t(packed ? 'k.home.countdown' : 'k.home.countdownNoPack', { hi, trip: next.name, n: daysBetween(today, next.startDate), packed })
  } else if (trips.length) {
    line = t('k.home.memories', { hi })
  }

  return <div className="k-home">
    <BoomiSay className="k-home-hello">{line}</BoomiSay>

    <div className="k-home-head">
      <h1 className="k-title" data-guide="my-trips">{t('home.title')}</h1>
      {trips.length > 0 && <button type="button" className="k-icon-btn" aria-label={t('k.home.search')} aria-expanded={searching} onClick={() => { setSearching(!searching); if (searching) setQuery('') }}>{searching ? <X size={18} /> : <Search size={18} />}</button>}
    </div>
    {searching && <label className="k-search"><Search size={17} aria-hidden="true" /><span className="sr-only">{t('home.search')}</span><input autoFocus type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('home.search')} /></label>}
    {trips.length > 1 && <div className="k-seg k-home-filter" role="group" aria-label={t('home.filter')}>{(['all', 'upcoming', 'past'] as const).map((value) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{t(`home.filter.${value}`)}</button>)}</div>}

    {featured && <Link to={`/trip/${featured.id}`} className={`k-card k-feature cover-${featured.theme}`}>
      {(featured.id === next?.id) && <span className="k-sticker k-feature-sticker">{t(active ? 'k.home.now' : 'k.home.next')}</span>}
      <ArtTile city={featured.destinations[0] || featured.origin} theme={featured.theme} tone="" className="k-feature-art" eager sizes="(max-width: 639px) 90vw, 560px" />
      <span className="k-card-s k-feature-info">
        <span className="k-feature-name">{featured.name}</span>
        <span className="k-chip-row">
          <span className="chip"><CalendarDays size={13} aria-hidden="true" />{formatRange(featured.startDate, featured.endDate, locale)}</span>
          <span className="chip">🐾 {t('k.home.cities', { n: new Set(featured.destinations).size || 1 })}</span>
          <span className="chip"><Users size={13} aria-hidden="true" />{t('k.home.people', { n: featured.travellers })}</span>
        </span>
      </span>
    </Link>}

    <div className="k-home-grid">
      {rest.map((trip, i) => {
        const status = tripStatus(trip, today)
        return <Link key={trip.id} to={`/trip/${trip.id}`} className={`k-card k-mini ${TONES[(i + 1) % TONES.length]}`}>
          <span className="k-mini-name">{trip.name}</span>
          <span className="k-sub">{t(status === 'past' ? 'k.home.past' : 'k.home.upcoming', { n: trip.days.length })}</span>
          <ArtTile city={trip.destinations[0] || trip.origin} theme={trip.theme} tone="" className="k-mini-art" sizes="200px" />
        </Link>
      })}
      {!search && <Link to="/new" className="k-card k-mini k-mini-new" data-guide="create-trip">
        <span className="k-mini-plus"><Plus size={22} aria-hidden="true" /></span>
        <span className="k-mini-name">{t('k.home.newTitle')}</span>
        <span className="k-sub">{t('k.home.newHint')}</span>
      </Link>}
    </div>

    {visible.length === 0 && trips.length > 0 && <div className="k-card k-empty"><p className="k-sub">{t('home.noMatches')}</p><button className="btn btn-ghost" onClick={() => { setQuery(''); setFilter('all') }}><X size={16} />{t('home.clearFilters')}</button></div>}
  </div>
}

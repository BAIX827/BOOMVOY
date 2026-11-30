import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Heart, Plus, Search, Trash2 } from 'lucide-react'
import { Modal } from '../ui'
import { useApp } from '../store'
import { useT } from '../i18n'
import { toISODate } from '../lib'
import { geocodePlace } from '../geo'
import DestinationArt, { IllustrationImg } from '../DestinationArt'
import { normalizeDestination } from '../illustrationCatalog'
import { ATLAS, atlasEntries, atlasMatch, checkinCount, startedTrips, tripVisits, type AtlasEntry } from '../footprints'
import type { FootprintPin } from '../FootprintMap'

const FootprintMap = lazy(() => import('../FootprintMap'))
type Section = 'been' | 'wish' | 'cities' | 'landmarks'

function Art({ entry }: { entry: AtlasEntry }) {
  return entry.art ? <IllustrationImg artKey={entry.art} sizes="(max-width: 767px) 45vw, 260px" /> : <DestinationArt city={entry.query} landscape="city" />
}

function monthLabel(date: string) {
  const [year, month] = date.split('-')
  return `${year}.${Number(month)}`
}

export default function Explore() {
  const trips = useApp((s) => s.trips)
  const footprints = useApp((s) => s.footprints)
  const toggleWish = useApp((s) => s.toggleWish)
  const toggleBeen = useApp((s) => s.toggleBeen)
  const addCustomPlace = useApp((s) => s.addCustomPlace)
  const removeCustomPlace = useApp((s) => s.removeCustomPlace)
  const setPlaceCoords = useApp((s) => s.setPlaceCoords)
  const nav = useNavigate()
  const { t, locale } = useT()
  const today = toISODate(new Date())

  const { visits, extra } = useMemo(() => tripVisits(trips, today), [trips, today])
  const entries = useMemo(() => atlasEntries(footprints, extra), [footprints, extra])
  const byKey = useMemo(() => new Map(entries.map((entry) => [entry.key, entry])), [entries])
  const been = useMemo(() => new Set([...visits.keys(), ...footprints.been].filter((key) => byKey.has(key))), [visits, footprints.been, byKey])
  const wish = useMemo(() => new Set(footprints.wish.filter((key) => byKey.has(key) && !been.has(key))), [footprints.wish, byKey, been])

  const [section, setSection] = useState<Section>(() => been.size ? 'been' : 'cities')
  const [query, setQuery] = useState('')
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState('')

  const coordsFor = (key: string) => visits.get(key)?.coords || footprints.coords[key]
  const beenOrder = useMemo(() => [...been].sort((a, b) => (visits.get(a)?.first || '9999').localeCompare(visits.get(b)?.first || '9999')), [been, visits])

  // Look up map positions for marked places that no trip stop located, one at a time to stay polite to the free geocoders.
  const missing = [...beenOrder, ...wish].filter((key) => !coordsFor(key)).slice(0, 12).join('|')
  useEffect(() => {
    if (!missing || !navigator.onLine) return
    let cancelled = false
    void (async () => {
      for (const key of missing.split('|')) {
        const entry = byKey.get(key)
        if (cancelled || !entry) return
        const hit = await geocodePlace(entry.query)
        if (cancelled) return
        if (hit) setPlaceCoords(key, { lat: hit.lat, lng: hit.lng })
        await new Promise((resolve) => setTimeout(resolve, 1100))
      }
    })()
    return () => { cancelled = true }
  }, [missing]) // eslint-disable-line react-hooks/exhaustive-deps

  const pins: FootprintPin[] = [...beenOrder, ...wish].flatMap((key) => {
    const coords = coordsFor(key)
    const entry = byKey.get(key)
    return coords && entry ? [{ key, name: entry.name[locale], coords, mark: been.has(key) ? 'been' as const : 'wish' as const }] : []
  })
  const route = beenOrder.filter((key) => visits.has(key) && byKey.get(key)?.kind !== 'landmarks').flatMap((key) => { const coords = coordsFor(key); return coords ? [coords] : [] })

  const atlasBeen = ATLAS.filter((entry) => been.has(entry.key)).length
  const cityCount = [...been].filter((key) => byKey.get(key)?.kind !== 'landmarks').length
  const search = normalizeDestination(query)
  const pool = section === 'been' ? [...beenOrder].reverse().map((key) => byKey.get(key)!)
    : section === 'wish' ? [...wish].map((key) => byKey.get(key)!)
    : entries.filter((entry) => section === 'cities' ? entry.kind !== 'landmarks' : entry.kind === 'landmarks')
  const shown = pool.filter((entry) => !search || [entry.query, entry.name.zh, entry.name.en].some((value) => normalizeDestination(value).includes(search)))
  const counts: Record<Section, number> = {
    been: been.size,
    wish: wish.size,
    cities: entries.filter((entry) => entry.kind !== 'landmarks').length,
    landmarks: ATLAS.filter((entry) => entry.kind === 'landmarks').length,
  }

  const open = openKey ? byKey.get(openKey) : undefined
  const openVisit = openKey ? visits.get(openKey) : undefined
  const custom = open && footprints.custom.some((place) => place.id === open.key)

  function add(mark: 'wish' | 'been', event?: FormEvent) {
    event?.preventDefault()
    const name = newName.trim()
    if (!name) return
    const match = atlasMatch(name)
    if (match) {
      if (!footprints[mark].includes(match.key)) (mark === 'wish' ? toggleWish : toggleBeen)(match.key)
    } else addCustomPlace(name, mark)
    setAdding(false)
    setNewName('')
    setQuery('')
    setSection(mark)
  }

  return (
    <div className="atlas-page fp-page">
      <header className="library-heading">
        <h1 className="display shelf-title">{t('fp.title')}</h1>
        <button type="button" className="btn btn-accent" onClick={() => setAdding(true)}><Plus size={17} aria-hidden="true" />{t('fp.add')}</button>
      </header>

      <div className="fp-top">
        <div className="k-me-stats fp-stats">
          <div className="k-card bg-peach"><b>{startedTrips(trips, today).length}</b><small>{t('k.me.trips')}</small></div>
          <div className="k-card bg-butter"><b>{cityCount}</b><small>{t('fp.cities')}</small></div>
          <div className="k-card bg-mint"><b>{checkinCount(trips)}</b><small>{t('k.me.checkins')}</small></div>
        </div>
        <div className="fp-map k-card"><Suspense fallback={null}><FootprintMap pins={pins} route={route} onSelect={setOpenKey} /></Suspense></div>
      </div>

      <div className="fp-progress" role="img" aria-label={t('fp.progress', { n: atlasBeen, total: ATLAS.length })}>
        <div className="fp-bar"><i style={{ width: `${Math.min(100, Math.max(atlasBeen ? 2 : 0, atlasBeen / ATLAS.length * 100))}%` }} /></div>
        <span>{t('fp.progress', { n: atlasBeen, total: ATLAS.length })}</span>
      </div>

      <section className="destination-library mb-10" aria-label={t('fp.title')}>
        <div className="atlas-toolbar">
          <div className="journal-filters" role="group" aria-label={t('fp.title')}>
            {(['been', 'wish', 'cities', 'landmarks'] as const).map((key) => <button key={key} type="button" aria-pressed={key === section} onClick={() => setSection(key)}>{t(key === 'cities' ? 'fp.cities.tab' : `fp.${key}`)} <small>{counts[key]}</small></button>)}
          </div>
          <label className="journal-search"><Search size={17} /><span className="sr-only">{t('atlas.search')}</span><input type="search" placeholder={t('atlas.search')} value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        </div>
        <div className="atlas-grid">
          {shown.map((entry) => {
            const visit = visits.get(entry.key)
            const isBeen = been.has(entry.key)
            return <button key={entry.key} type="button" className="atlas-tile fp-tile" onClick={() => setOpenKey(entry.key)} aria-label={`${entry.name[locale]}${isBeen ? ` · ${t('fp.been')}` : wish.has(entry.key) ? ` · ${t('fp.wish')}` : ''}`}>
              <Art entry={entry} />
              {isBeen && <span className="fp-stamp" aria-hidden="true">{t('fp.been')}{visit && visit.trips.length > 1 ? <b>×{visit.trips.length}</b> : null}</span>}
              {wish.has(entry.key) && <span className="fp-heart" aria-hidden="true"><Heart size={14} fill="currentColor" /></span>}
              <span className="atlas-caption">{entry.name[locale]}{visit && <small>{monthLabel(visit.first)}</small>}</span>
            </button>
          })}
        </div>
        {shown.length === 0 && <p className="notebook-empty" role="status">{search ? t('atlas.noResults') : t(section === 'wish' ? 'fp.emptyWish' : 'fp.emptyBeen')}</p>}
      </section>

      {open && <Modal open title={open.name[locale]} onClose={() => setOpenKey(null)}>
        <div className="fp-sheet">
          <div className="fp-sheet-art"><Art entry={open} /></div>
          {openVisit && <p className="k-sub">{openVisit.tripNames.join(' · ')} · {monthLabel(openVisit.first)}</p>}
          <div className="fp-actions">
            <button type="button" className={`btn btn-ghost${wish.has(open.key) ? ' is-on' : ''}`} aria-pressed={wish.has(open.key)} disabled={been.has(open.key)} onClick={() => toggleWish(open.key)}><Heart size={16} aria-hidden="true" />{t('fp.wish')}</button>
            <button type="button" className={`btn btn-ghost${been.has(open.key) ? ' is-on' : ''}`} aria-pressed={been.has(open.key)} disabled={!!openVisit} onClick={() => toggleBeen(open.key)}><Check size={16} aria-hidden="true" />{t('fp.been')}</button>
            <button type="button" className="btn" onClick={() => nav(`/new?destination=${encodeURIComponent(open.query)}`)}>{t('fp.newTrip')}</button>
          </div>
          {custom && <button type="button" className="btn btn-ghost fp-remove" onClick={() => { removeCustomPlace(open.key); setOpenKey(null) }}><Trash2 size={16} aria-hidden="true" />{t('fp.remove')}</button>}
        </div>
      </Modal>}

      {adding && <Modal open title={t('fp.addTitle')} onClose={() => setAdding(false)}>
        <form className="space-y-4" onSubmit={(event) => add('wish', event)}>
          <input className="field" value={newName} maxLength={80} onChange={(event) => setNewName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault() }} placeholder={t('fp.addPlaceholder')} aria-label={t('fp.addTitle')} />
          <div className="fp-actions fp-actions-2">
            <button type="submit" className="btn btn-ghost" disabled={!newName.trim()}><Heart size={16} aria-hidden="true" />{t('fp.wish')}</button>
            <button type="button" className="btn" disabled={!newName.trim()} onClick={() => add('been')}><Check size={16} aria-hidden="true" />{t('fp.been')}</button>
          </div>
        </form>
      </Modal>}
    </div>
  )
}

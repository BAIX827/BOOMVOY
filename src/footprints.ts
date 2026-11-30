import type { Coords, Trip } from './types'
import { activePlaces } from './domain'
import { ILLUSTRATION_DESTINATIONS } from './illustrationDestinations'
import { destinationIllustration, landmarkIllustration, normalizeDestination } from './illustrationCatalog'

/** Places the traveller marked by hand, plus cities they typed in themselves. Trip history is derived, never stored. */
export type CustomPlace = { id: string; name: string; addedAt: string }
export type FootprintState = {
  wish: string[]
  been: string[]
  custom: CustomPlace[]
  coords: Record<string, Coords>
}
export const EMPTY_FOOTPRINTS: FootprintState = { wish: [], been: [], custom: [], coords: {} }

export type AtlasKind = 'cities' | 'landmarks' | 'custom'
export type AtlasEntry = {
  key: string
  kind: AtlasKind
  /** Name used for illustration lookup, geocoding and trip prefill. */
  query: string
  name: { zh: string; en: string }
  /** Art key such as cities/tokyo-v1, or undefined to use the generic city scene. */
  art?: string
}

export type Visit = { first: string; trips: string[]; tripNames: string[]; coords?: Coords }

export const ATLAS: AtlasEntry[] = ILLUSTRATION_DESTINATIONS.map((entry) => ({
  key: entry.id,
  kind: entry.kind as AtlasKind,
  query: entry.city,
  name: { zh: entry.name.zh, en: entry.name.en },
  art: `${entry.kind}/${entry.id}-v1`,
}))
const atlasByArt = new Map(ATLAS.map((entry) => [entry.art, entry]))

/** The catalog entry for a typed name, using the same exact aliases as the illustrations. */
export function atlasMatch(name: string): AtlasEntry | undefined {
  const art = destinationIllustration(name)
  return art.startsWith('generic/') ? undefined : atlasByArt.get(art)
}

export function customKey(name: string) {
  return `place:${normalizeDestination(name)}`
}

function mean(points: Coords[]): Coords | undefined {
  if (!points.length) return undefined
  return { lat: points.reduce((sum, p) => sum + p.lat, 0) / points.length, lng: points.reduce((sum, p) => sum + p.lng, 0) / points.length }
}

/** Cities and landmarks from trip days that have already happened, keyed like atlas entries. */
export function tripVisits(trips: Trip[], today: string) {
  const visits = new Map<string, Visit>()
  const extra = new Map<string, AtlasEntry>()
  const points = new Map<string, Coords[]>()
  const note = (key: string, trip: Trip, date: string, coords: Coords[]) => {
    const visit = visits.get(key) || { first: date, trips: [], tripNames: [] }
    if (date < visit.first) visit.first = date
    if (!visit.trips.includes(trip.id)) { visit.trips.push(trip.id); visit.tripNames.push(trip.name) }
    visits.set(key, visit)
    points.set(key, [...(points.get(key) || []), ...coords])
  }
  for (const trip of trips) {
    if (trip.template) continue
    for (const day of trip.days) {
      if (!day.date || day.date > today || !day.city.trim()) continue
      const places = activePlaces(day)
      const match = atlasMatch(day.city)
      const key = match?.key || customKey(day.city)
      if (!match && !extra.has(key)) extra.set(key, { key, kind: 'custom', query: day.city.trim(), name: { zh: day.city.trim(), en: day.city.trim() } })
      note(key, trip, day.date, places.flatMap((place) => place.coords ? [place.coords] : []))
      for (const place of places) {
        if (!place.checkedIn) continue
        const art = landmarkIllustration(place.name)
        const landmark = art ? atlasByArt.get(art) : undefined
        if (landmark) note(landmark.key, trip, day.date, place.coords ? [place.coords] : [])
      }
    }
  }
  for (const [key, visit] of visits) visit.coords = mean(points.get(key) || [])
  return { visits, extra: [...extra.values()] }
}

export function checkinCount(trips: Trip[]) {
  return trips.filter((trip) => !trip.template).reduce((sum, trip) => sum + trip.days.reduce((n, day) => n + activePlaces(day).filter((place) => place.checkedIn).length, 0), 0)
}

export function startedTrips(trips: Trip[], today: string) {
  return trips.filter((trip) => !trip.template && trip.startDate && trip.startDate <= today)
}

/** Every entry the page can show: catalog, typed-in places, and trip cities outside the catalog. */
export function atlasEntries(state: FootprintState, extra: AtlasEntry[]): AtlasEntry[] {
  const custom = state.custom.map((place): AtlasEntry => ({ key: place.id, kind: 'custom', query: place.name, name: { zh: place.name, en: place.name } }))
  const seen = new Set(custom.map((entry) => entry.key))
  return [...custom, ...extra.filter((entry) => !seen.has(entry.key)), ...ATLAS]
}

export function toggled(list: string[], key: string) {
  return list.includes(key) ? list.filter((value) => value !== key) : [...list, key]
}

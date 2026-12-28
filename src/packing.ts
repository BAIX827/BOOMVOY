import { uid } from './lib'
import type { PackBag, PackCategory, PackItem, PackingState, Trip } from './types'

export const PACK_CATS: PackCategory[] = ['docs', 'money', 'keys', 'tech', 'clothes', 'toiletries', 'health', 'other']
export const PACK_BAGS: PackBag[] = ['suitcase', 'carryon', 'personal']
export const FLIGHT_TIPS = ['powerBank', 'liquids', 'lighter', 'knife', 'battery'] as const

type Seed = {
  catalogId: string
  category: PackCategory
  bag: PackBag
  qty?: number
  suggested?: boolean
}

const ESSENTIALS: Seed[] = [
  { catalogId: 'passport', category: 'docs', bag: 'personal' },
  { catalogId: 'idCard', category: 'docs', bag: 'personal' },
  { catalogId: 'bankCards', category: 'money', bag: 'personal' },
  { catalogId: 'wallet', category: 'money', bag: 'personal' },
  { catalogId: 'cash', category: 'money', bag: 'personal' },
  { catalogId: 'houseKeys', category: 'keys', bag: 'personal' },
  { catalogId: 'carKeys', category: 'keys', bag: 'personal' },
  { catalogId: 'phone', category: 'tech', bag: 'personal' },
  { catalogId: 'charger', category: 'tech', bag: 'carryon' },
  { catalogId: 'powerBank', category: 'tech', bag: 'carryon' },
  { catalogId: 'earphones', category: 'tech', bag: 'personal' },
  { catalogId: 'adapter', category: 'tech', bag: 'carryon' },
  { catalogId: 'toothbrush', category: 'toiletries', bag: 'carryon' },
  { catalogId: 'toothpaste', category: 'toiletries', bag: 'carryon' },
  { catalogId: 'skincare', category: 'toiletries', bag: 'suitcase' },
  { catalogId: 'meds', category: 'health', bag: 'carryon' },
  { catalogId: 'sunglasses', category: 'other', bag: 'personal' },
]

const RETURN_SEEDS: Seed[] = [
  { catalogId: 'souvenirs', category: 'other', bag: 'suitcase', qty: 1, suggested: true },
  { catalogId: 'hotelCharger', category: 'tech', bag: 'personal', qty: 1, suggested: true },
]

export function tripDays(trip: Trip) {
  return Math.max(1, trip.days.length)
}

export function weatherRange(trip: Trip) {
  // Days whose weather has not loaded yet carry a 16–24° placeholder; it must not decide the packing list.
  const known = trip.days.filter((d) => d.weather.source !== 'placeholder')
  if (!known.length) return { tMin: 16, tMax: 24, rain: false, snow: false, known: false }
  return {
    tMin: Math.min(...known.map((d) => d.weather.tMin)),
    tMax: Math.max(...known.map((d) => d.weather.tMax)),
    rain: known.some(
      (d) => d.weather.rainProb >= 45 || d.weather.condition === 'rain' || d.weather.condition === 'storm',
    ),
    snow: known.some((d) => d.weather.condition === 'snow'),
    known: true,
  }
}

export function tripFlies(trip: Trip) {
  return (
    trip.transportModes.includes('flight') ||
    trip.days.some((d) => d.transportMode === 'flight') ||
    trip.bookings.some((b) => b.kind === 'flight') ||
    trip.saved.some((s) => s.kind === 'flight')
  )
}

function toItem(s: Seed): PackItem {
  return {
    id: uid(),
    catalogId: s.catalogId,
    name: '',
    category: s.category,
    bag: s.bag,
    qty: s.qty ?? 1,
    packedOut: false,
    packedBack: false,
    suggested: !!s.suggested,
  }
}

export function clothingSeeds(trip: Trip): Seed[] {
  const n = tripDays(trip)
  const w = weatherRange(trip)
  const laundryWindow = Math.min(n, 7)
  const warmDays = trip.days.filter((day) => day.weather.tMax >= 20).length || n
  const coolDays = trip.days.filter((day) => day.weather.tMin <= 18).length
  const out: Seed[] = [
    { catalogId: 'underwear', category: 'clothes', bag: 'suitcase', qty: Math.min(n + 1, 8), suggested: true },
    { catalogId: 'socks', category: 'clothes', bag: 'suitcase', qty: Math.min(n + 1, 8), suggested: true },
    { catalogId: 'pants', category: 'clothes', bag: 'suitcase', qty: Math.min(3, Math.max(1, Math.ceil(n / 3))), suggested: true },
  ]
  if (warmDays > 0) {
    out.push({ catalogId: 'tees', category: 'clothes', bag: 'suitcase', qty: Math.min(warmDays, laundryWindow), suggested: true })
  }
  if (coolDays > 0) {
    out.push({
      catalogId: 'longSleeve',
      category: 'clothes',
      bag: 'suitcase',
      qty: Math.min(3, Math.max(1, Math.ceil(coolDays / (w.tMin <= 12 ? 1.5 : 2)))),
      suggested: true,
    })
  }
  if (w.tMin <= 14) {
    out.push({ catalogId: 'sweater', category: 'clothes', bag: 'suitcase', qty: w.tMin <= 8 ? 2 : 1, suggested: true })
  }
  if (w.tMin <= 8 || w.snow) {
    out.push({ catalogId: 'coat', category: 'clothes', bag: 'suitcase', qty: 1, suggested: true })
  }
  if (w.rain) {
    out.push({ catalogId: 'rainJacket', category: 'clothes', bag: 'carryon', qty: 1, suggested: true })
    out.push({ catalogId: 'umbrella', category: 'other', bag: 'personal', qty: 1, suggested: true })
  }
  if (w.tMax >= 26) {
    out.push({ catalogId: 'sunscreen', category: 'toiletries', bag: 'carryon', qty: 1, suggested: true })
    out.push({ catalogId: 'hat', category: 'other', bag: 'personal', qty: 1, suggested: true })
  }
  return out
}

function mergeSeeds(packing: PackingState, seeds: Seed[]): PackingState {
  const have = new Set(packing.items.map((i) => i.catalogId).filter(Boolean) as string[])
  const dismissed = new Set(packing.dismissed || [])
  const add = seeds.filter((s) => !have.has(s.catalogId) && !dismissed.has(s.catalogId)).map(toItem)
  const items = packing.items.map((item) => {
    if (!item.suggested || item.packedOut || !item.catalogId) return item
    const seed = seeds.find((s) => s.catalogId === item.catalogId)
    if (seed?.qty && seed.qty !== item.qty) return { ...item, qty: seed.qty }
    return item
  })
  return { ...packing, items: add.length ? [...items, ...add] : items }
}

/** Car keys only make sense when someone drives (self-drive day/mode or a rental car). */
export function tripDrives(trip: Trip) {
  return (
    !!trip.transportModes?.includes('self-drive') ||
    !!trip.days?.some((d) => d.transportMode === 'self-drive') ||
    !!trip.bookings?.some((b) => b.kind === 'rental-car') ||
    !!trip.saved?.some((s) => s.kind === 'rental-car')
  )
}

export function emptyPacking(trip: Trip): PackingState {
  const drives = tripDrives(trip)
  return {
    phase: 'out',
    groupBy: 'category',
    dismissed: [],
    items: [...ESSENTIALS.filter((seed) => drives || seed.catalogId !== 'carKeys').map(toItem), ...clothingSeeds(trip).map(toItem)],
  }
}

export function applyPackingSuggestions(trip: Trip, packing: PackingState): PackingState {
  return mergeSeeds(packing, clothingSeeds(trip))
}

export function applyReturnExtras(packing: PackingState): PackingState {
  return mergeSeeds(packing, RETURN_SEEDS)
}

export function customPackItem(name: string, category: PackCategory, bag: PackBag): PackItem {
  return {
    id: uid(),
    name: name.trim(),
    category,
    bag,
    qty: 1,
    packedOut: false,
    packedBack: false,
  }
}

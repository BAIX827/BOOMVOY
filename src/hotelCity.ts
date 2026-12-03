import type { SavedItem, Trip } from './types'

/** The city a saved hotel belongs to: the one picked when saving it, else a trip city named in its name or note. */
export function hotelCity(item: SavedItem, trip: Pick<Trip, 'days'>): string {
  const cities = Array.from(new Set(trip.days.map((day) => day.city).filter(Boolean)))
  const picked = item.meta?.city
  if (picked && cities.includes(picked)) return picked
  const text = `${item.name} ${item.subtitle || ''}`.toLowerCase()
  return cities.find((city) => text.includes(city.toLowerCase())) || ''
}

import { useApp } from './store'
import { uid } from './lib'
import { destinationBlocks, type ParsedItinerary } from './itineraryImport'
import type { ThemeId } from './types'

/** Creates a trip from a parsed AI itinerary and fills every day's city, stay, notes and stops. */
export function createImportedTrip(parsed: ParsedItinerary, theme: ThemeId = 'cream') {
  const { createTrip, updateTrip, profile } = useApp.getState()
  const { destinations, destinationDays } = destinationBlocks(parsed)
  const id = createTrip({
    name: parsed.name || destinations[0] || 'Trip',
    origin: parsed.origin || profile.homeCity,
    destinations,
    startDate: parsed.startDate,
    endDate: parsed.endDate,
    travellers: parsed.travellers,
    members: [],
    budgetPerPerson: parsed.budgetPerPerson || 0,
    homeCurrency: profile.homeCurrency,
    theme,
    transportModes: ['public'],
    destinationDays,
  })
  const trip = useApp.getState().trips.find((item) => item.id === id)
  if (!trip) return id
  const byDate = new Map(parsed.days.map((day) => [day.date, day]))
  updateTrip(id, {
    days: trip.days.map((day) => {
      const source = byDate.get(day.date)
      if (!source) return day
      return {
        ...day,
        city: source.city || day.city,
        stay: source.stay || day.stay,
        notes: source.notes || day.notes,
        planA: source.stops.map((stop) => ({ ...stop, id: uid() })),
      }
    }),
  })
  return id
}

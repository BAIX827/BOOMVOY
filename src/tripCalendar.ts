import type { DayPlan, Trip } from './types'

/**
 * 加入日历和提醒事项 (docs/CALENDAR.md): turns a trip into calendar events (each timed stop, plus the trip itself)
 * and reminders (packing, unbooked bookings, tickets, gifts). Pure: the native bridge or the .ics file writes them.
 * Times are the trip's local wall-clock times (floating), so 09:00 in Kyoto stays 09:00 wherever the phone is.
 */
export type CalItem = {
  uid: string
  title: string
  /** YYYY-MM-DD */
  date: string
  /** HH:MM; without it the item is all-day. */
  time?: string
  durationMin?: number
  /** All-day items spanning several days end on this date (inclusive). */
  endDate?: string
  location?: string
  notes?: string
  /** Minutes before the start for an alert; undefined = none. */
  alarmMin?: number
}

type T = (key: string, vars?: Record<string, string | number>) => string

const active = (day: DayPlan) => (day.activePlan === 'B' ? day.planB : day.planA)
const validTime = (v?: string) => (v && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : undefined)
export const calendarTag = (tripId: string) => `#boomvoy-${tripId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) || 'trip'}`

function addDays(date: string, n: number) {
  const [y, m, d] = date.split('-').map(Number)
  const at = new Date(Date.UTC(y, m - 1, d + n))
  return at.toISOString().slice(0, 10)
}

export type CalendarScope = 'all' | string

/** Events: the trip as one all-day span, then every stop that has a time (the active plan of each day). */
export function calendarEvents(trip: Trip, t: T, { scope = 'all', alarmMin }: { scope?: CalendarScope; alarmMin?: number } = {}) {
  const days = scope === 'all' ? trip.days : trip.days.filter((day) => day.id === scope)
  const items: CalItem[] = []
  let untimed = 0
  if (scope === 'all' && trip.startDate) {
    items.push({ uid: `${trip.id}-trip`, title: `✈️ ${trip.name}`, date: trip.startDate, endDate: trip.endDate || trip.startDate,
      notes: [trip.destinations.filter(Boolean).join(' → '), t('cal.fromApp')].filter(Boolean).join('\n') })
  }
  for (const day of days) {
    for (const stop of active(day)) {
      const time = validTime(stop.time)
      if (!time) { untimed++; continue }
      const notes = [stop.notes, stop.ticketUrl ? `${t('cal.ticket')} ${stop.ticketUrl}` : stop.ticketNeeded && !stop.booked ? t('cal.needTicket') : '',
        day.stay ? `${t('cal.stay')} ${day.stay}` : ''].filter(Boolean).join('\n')
      items.push({ uid: `${trip.id}-${stop.id}`, title: stop.name, date: day.date, time, durationMin: Math.min(Math.max(stop.durationMin || 60, 15), 12 * 60),
        location: stop.address || [stop.name, day.city].filter(Boolean).join(', '), notes: notes || undefined, alarmMin })
    }
  }
  return { items, untimed }
}

/** Reminders: what has to be done before or during the trip, each due when it is still useful. */
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** Reminders only for what is still ahead: nothing once the trip is over, no packing once it has started. */
export function tripReminders(trip: Trip, t: T, today = localToday()) {
  const items: CalItem[] = []
  if (trip.endDate && trip.endDate < today) return items
  const start = trip.startDate || today
  const notBefore = (date: string) => (date < today ? today : date)

  const unpacked = (trip.packing?.items || []).filter((item) => !item.packedOut)
  if (unpacked.length && start >= today) {
    items.push({ uid: `${trip.id}-pack`, title: t('cal.r.pack', { n: unpacked.length }), date: notBefore(addDays(start, -1)), time: '20:00',
      notes: unpacked.map((item) => `· ${item.name}${item.qty > 1 ? ` ×${item.qty}` : ''}`).join('\n') })
  }
  for (const booking of trip.bookings || []) {
    if (booking.status !== 'need' || (booking.date && booking.date < today)) continue
    const due = booking.date ? notBefore(addDays(booking.date, -14)) : notBefore(addDays(start, -14))
    items.push({ uid: `${trip.id}-book-${booking.id}`, title: t('cal.r.book', { name: booking.name }), date: due, time: '10:00',
      notes: [booking.date ? t('cal.r.on', { date: booking.date }) : '', booking.url, booking.notes].filter(Boolean).join('\n') || undefined })
  }
  for (const day of trip.days) {
    for (const stop of active(day)) {
      if (!stop.ticketNeeded || stop.booked || day.date < today) continue
      items.push({ uid: `${trip.id}-ticket-${stop.id}`, title: t('cal.r.ticket', { name: stop.name }), date: notBefore(addDays(day.date, -3)), time: '10:00',
        notes: [t('cal.r.on', { date: day.date }), stop.ticketUrl].filter(Boolean).join('\n') })
    }
  }
  const gifts = (trip.gifts || []).filter((gift) => gift.status === 'need')
  if (gifts.length && trip.endDate) {
    items.push({ uid: `${trip.id}-gifts`, title: t('cal.r.gifts', { n: gifts.length }), date: notBefore(addDays(trip.endDate, -1)), time: '18:00',
      notes: gifts.map((gift) => `· ${gift.item}${gift.forWhom ? ` → ${gift.forWhom}` : ''}${gift.city ? ` (${gift.city})` : ''}`).join('\n') })
  }
  return items
}

// ---------- .ics (web, and Mac/iPhone without the App) ----------
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|[\r\n]/g, '\\n')
const compact = (date: string) => date.replace(/-/g, '')
function stamp(date: string, time: string, plusMin = 0) {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  const at = new Date(Date.UTC(y, m - 1, d, hh, mm + plusMin))
  return at.toISOString().slice(0, 16).replace(/[-:]/g, '') + '00'
}
/** Fold at UTF-8 character boundaries; the continuation space counts toward the 75-byte limit. */
function fold(line: string) {
  let result = '', bytes = 0
  for (const char of line) {
    const point = char.codePointAt(0)!
    const size = point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4
    if (bytes + size > 75) { result += '\r\n '; bytes = 1 }
    result += char
    bytes += size
  }
  return result
}

export function tripIcs(trip: Trip, items: CalItem[], now = new Date()) {
  const dtstamp = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  const tag = calendarTag(trip.id)
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BoomVoy//Trip//ZH', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${esc(trip.name)}`]
  for (const item of items) {
    lines.push('BEGIN:VEVENT', `UID:${esc(item.uid)}@boomvoy`, `DTSTAMP:${dtstamp}`)
    if (item.time) lines.push(`DTSTART:${stamp(item.date, item.time)}`, `DTEND:${stamp(item.date, item.time, item.durationMin || 60)}`)
    else lines.push(`DTSTART;VALUE=DATE:${compact(item.date)}`, `DTEND;VALUE=DATE:${compact(addDays(item.endDate || item.date, 1))}`)
    lines.push(`SUMMARY:${esc(item.title)}`)
    if (item.location) lines.push(`LOCATION:${esc(item.location)}`)
    lines.push(`DESCRIPTION:${esc([item.notes, tag].filter(Boolean).join('\n'))}`)
    if (item.alarmMin !== undefined) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(item.title)}`, `TRIGGER:-PT${Math.max(0, Math.round(item.alarmMin))}M`, 'END:VALARM')
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}

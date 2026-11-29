import assert from 'node:assert/strict'
import { japanTrip } from '../src/data'
import { calendarEvents, calendarTag, tripIcs, tripReminders } from '../src/tripCalendar'

const t = (key: string, vars: Record<string, string | number> = {}) => `${key}${Object.keys(vars).length ? JSON.stringify(vars) : ''}`
const trip = japanTrip()

// Events: the trip span first, then every timed stop of the active plan, with the alert and a floating local time.
{
  const { items, untimed } = calendarEvents(trip, t, { alarmMin: 30 })
  assert.equal(items[0].uid, `${trip.id}-trip`)
  assert.equal(items[0].date, trip.startDate)
  assert.equal(items[0].endDate, trip.endDate)
  const timed = trip.days.flatMap((day) => (day.activePlan === 'B' ? day.planB : day.planA).filter((stop) => stop.time))
  assert.equal(items.length - 1, timed.length)
  assert.equal(untimed, trip.days.flatMap((day) => (day.activePlan === 'B' ? day.planB : day.planA)).length - timed.length)
  assert.ok(items.slice(1).every((item) => item.time && item.alarmMin === 30 && item.location))

  const oneDay = calendarEvents(trip, t, { scope: trip.days[1].id })
  assert.ok(oneDay.items.every((item) => item.date === trip.days[1].date))
  assert.ok(oneDay.items.every((item) => item.alarmMin === undefined))
}

// Reminders: packing the day before, unbooked bookings two weeks ahead, never in the past.
{
  const withTodos = { ...trip,
    packing: { phase: 'out' as const, groupBy: 'category' as const, dismissed: [], items: [
      { id: 'p1', name: 'Passport', category: 'docs' as const, bag: 'personal' as const, qty: 1, packedOut: false, packedBack: false },
      { id: 'p2', name: 'Socks', category: 'clothes' as const, bag: 'suitcase' as const, qty: 3, packedOut: true, packedBack: false },
    ] },
    bookings: [{ id: 'b1', kind: 'hotel' as const, name: 'Ryokan', status: 'need' as const, date: '2026-09-28' }],
  }
  const items = tripReminders(withTodos, t, '2026-06-01')
  const pack = items.find((item) => item.uid.endsWith('-pack'))!
  assert.equal(pack.date, '2026-09-24')
  assert.ok(pack.notes!.includes('Passport') && !pack.notes!.includes('Socks'))
  assert.equal(items.find((item) => item.uid.endsWith('-book-b1'))!.date, '2026-09-14')
  const late = tripReminders(withTodos, t, '2026-09-20')
  assert.ok(late.every((item) => item.date >= '2026-09-20'))
  assert.ok(!tripReminders(withTodos, t, '2026-09-26').some((item) => item.uid.endsWith('-pack')))
  assert.deepEqual(tripReminders(withTodos, t, '2026-11-30'), [])
}

// .ics: CRLF lines, stable UIDs, floating times, all-day end is exclusive, alarm, tag in the description.
{
  const { items } = calendarEvents(trip, t, { alarmMin: 15 })
  const ics = tripIcs(trip, items, new Date('2026-06-01T00:00:00Z'))
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'))
  assert.ok(ics.includes(`UID:${trip.id}-trip@boomvoy`))
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20260925') && ics.includes('DTEND;VALUE=DATE:20261005'))
  assert.match(ics, /DTSTART:2026\d{4}T\d{6}\r\n/)
  assert.ok(!/DTSTART:\d{8}T\d{6}Z/.test(ics))
  assert.ok(ics.includes('TRIGGER:-PT15M'))
  assert.ok(ics.includes(calendarTag(trip.id)))
  assert.ok(ics.split('\r\n').every((line) => new TextEncoder().encode(line).length <= 75))
  assert.equal(calendarTag('a b/c!'), '#boomvoy-abc')
}

console.log('trip calendar ok')

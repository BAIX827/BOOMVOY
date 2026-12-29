import assert from 'node:assert/strict'
import test from 'node:test'
import { japanTrip } from '../src/data'
import { budgetCategoryActuals, budgetTotals } from '../src/domain'
import { insertByTime, linkSampleExpenses, upcomingSample } from '../src/store'
import type { PlaceStop } from '../src/types'

const stop = (id: string, time: string) => ({ id, name: id, time }) as PlaceStop
const ids = (places: PlaceStop[]) => places.map((place) => place.id).join('')

test('a new stop lands in time order, untimed ones go last', () => {
  const day = [stop('a', '10:00'), stop('b', '14:00')]
  assert.equal(ids(insertByTime(day, stop('x', '09:00'))), 'xab')
  assert.equal(ids(insertByTime(day, stop('x', '10:00'))), 'axb')
  assert.equal(ids(insertByTime(day, stop('x', '18:00'))), 'abx')
  assert.equal(ids(insertByTime(day, stop('x', ''))), 'abx')
})

test('the sample trip moves to the next September once it has started', () => {
  assert.equal(upcomingSample(japanTrip(), '2026-09-25').startDate, '2026-09-25')
  const moved = upcomingSample(japanTrip(), '2026-12-29')
  assert.equal(moved.name, 'Japan 2027')
  assert.equal(moved.startDate, '2027-09-25')
  assert.equal(moved.endDate, '2027-10-04')
  assert.deepEqual([moved.days[0].date, moved.days.at(-1)!.date], ['2027-09-25', '2027-10-04'])
  assert.ok(moved.bookings.filter((item) => item.date).every((item) => item.date! >= '2027'))
})

test('paid tickets count as spent, but only once when synced to the ledger', () => {
  const trip = japanTrip()
  assert.equal(budgetTotals(trip).paid, 1270 + 804 + 36 + 186)
  assert.deepEqual(trip.budget.map((item) => budgetCategoryActuals(trip, item.name).paid), trip.budget.map((item) => item.paid))
  const unsynced = { ...trip, expenses: [] }
  assert.equal(budgetTotals(unsynced).paid, budgetTotals(trip).paid)
  const back = { ...trip, bookings: trip.bookings.map((item) => item.id === 'bk-2' ? { ...item, status: 'booked' as const } : item) }
  assert.equal(budgetTotals(back).paid, budgetTotals(trip).paid - 641)
})

test('an older saved sample gets its expenses tied to tickets; edited ones are left alone', () => {
  const trip = japanTrip()
  const old = { ...trip, expenses: trip.expenses.map(({ bookingId: _, ...item }) => item.id === 'ex-1' ? { ...item, amount: 1258 } : item) }
  assert.deepEqual(linkSampleExpenses(old), trip.expenses)
  assert.equal(linkSampleExpenses({ ...old, expenses: [{ ...old.expenses[0], amount: 999 }] })[0].bookingId, undefined)
})

import assert from 'node:assert/strict'
import { japanTrip } from '../src/data'
import { atlasEntries, atlasMatch, customKey, EMPTY_FOOTPRINTS, startedTrips, tripVisits } from '../src/footprints'
import { useApp } from '../src/store'

// Catalog aliases resolve to the illustrated entry; unknown names stay custom.
assert.equal(atlasMatch('东京')?.key, 'tokyo')
assert.equal(atlasMatch('Tokyo')?.key, 'tokyo')
assert.equal(atlasMatch('Hakone'), undefined)

// Only days on or before today count as visited; templates never count.
const trip = japanTrip()
const before = tripVisits([trip], '2000-01-01')
assert.equal(before.visits.size, 0)
const after = tripVisits([trip, { ...trip, id: 'tpl', template: true }], '2099-12-31')
assert.ok(after.visits.size > 0)
for (const visit of after.visits.values()) assert.deepEqual(visit.trips, [trip.id])
const firstCity = atlasMatch(trip.days[0].city)?.key || customKey(trip.days[0].city)
assert.equal(after.visits.get(firstCity)?.first, trip.days[0].date)
assert.equal(startedTrips([trip], '2000-01-01').length, 0)

// Trip cities outside the catalog appear as their own entries, once.
const offCatalog = { ...trip, id: 'x', days: [{ ...trip.days[0], city: 'Hakone', date: '2020-01-01' }] }
const { extra } = tripVisits([offCatalog], '2099-12-31')
assert.deepEqual(extra.map((entry) => entry.key), [customKey('Hakone')])
assert.equal(atlasEntries(EMPTY_FOOTPRINTS, extra).filter((entry) => entry.key === customKey('Hakone')).length, 1)

// Store: custom places can be added, marked and removed without leaving stale marks.
const store = useApp.getState()
const id = store.addCustomPlace('  Hakone  ', 'wish')
assert.equal(id, customKey('Hakone'))
assert.deepEqual(useApp.getState().footprints.wish, [id])
assert.equal(useApp.getState().addCustomPlace('hakone', 'been'), id)
assert.equal(useApp.getState().footprints.custom.length, 1)
useApp.getState().setPlaceCoords(id, { lat: 35.2, lng: 139.0 })
useApp.getState().removeCustomPlace(id)
assert.deepEqual(useApp.getState().footprints, EMPTY_FOOTPRINTS)
useApp.getState().toggleWish('paris')
useApp.getState().toggleWish('paris')
assert.deepEqual(useApp.getState().footprints.wish, [])

console.log('footprints ok')

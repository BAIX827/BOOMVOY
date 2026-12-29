import { completeMemberNames } from './travelMembers'
import { t as translate, resolveLocale } from './i18n'
import { canEditTrip, useShared } from './collaborationState'
import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type {
  Booking,
  CompareBoard,
  Coords,
  DayPlan,
  Expense,
  GiftItem,
  PlaceStop,
  PlanVariant,
  Profile,
  SavedItem,
  ThemeId,
  TransportMode,
  Trip,
  WeatherSnap,
} from './types'
import { emptyBudget, japanTrip, oceanRoadTrip } from './data'
import { localizeSample, SAMPLE_TRIP_IDS } from './sampleI18n'
import { emptyPacking } from './packing'
import { cityForDay, copyJSON, eachDate, toISODate, uid } from './lib'
import { hasTravelRecord, planFingerprint, prepareRecommendation, type RecommendationApplyResult, type RecommendationMode, type RecommendationUndo } from './recommendationApplication'
import { selectDecision } from './decisionSelection'
import type { DecisionCandidate, DecisionPreferences } from './decisionTypes'
import { rescheduleTrip, scheduleDraft, shiftDate } from './tripSchedule'
import { settle } from './domain'
import { reconcileBookingLinks } from './bookingLinkage'
import { EMPTY_FOOTPRINTS, customKey, toggled, type FootprintState } from './footprints'

interface AppState {
  profile: Profile
  trips: Trip[]
  footprints: FootprintState
  toggleWish: (key: string) => void
  toggleBeen: (key: string) => void
  addCustomPlace: (name: string, mark: 'wish' | 'been') => string
  removeCustomPlace: (id: string) => void
  setPlaceCoords: (key: string, coords: Coords) => void
  setProfile: (p: Partial<Profile>) => void
  createTrip: (draft: {
    name: string
    origin: string
    destinations: string[]
    startDate: string
    endDate: string
    travellers: number
    members: string[]
    budgetPerPerson: number
    homeCurrency: string
    theme: ThemeId
    transportModes: TransportMode[]
    destinationDays?: number[]
  }) => string
  updateTrip: (id: string, patch: Partial<Trip>) => void
  deleteTrip: (id: string) => void
  cloneTrip: (id: string, asMine?: boolean, startDate?: string) => string
  cloneDay: (tripId: string, dayId: string, targetTripId: string) => void
  addDayPlace: (tripId: string, dayId: string, plan: PlanVariant, place: Omit<PlaceStop, 'id'>) => string
  scheduleSaved: (tripId: string, savedId: string, dayId: string, time: string, checkout?: string) => string | null
  updatePlace: (tripId: string, dayId: string, plan: PlanVariant, placeId: string, patch: Partial<PlaceStop>) => void
  removePlace: (tripId: string, dayId: string, plan: PlanVariant, placeId: string) => void
  reorderPlaces: (tripId: string, dayId: string, plan: PlanVariant, ids: string[]) => void
  setActivePlan: (tripId: string, dayId: string, plan: PlanVariant) => void
  replacePlaces: (tripId: string, dayId: string, plan: PlanVariant, places: PlaceStop[]) => void
  applyRecommendation: (tripId: string, dayId: string, plan: PlanVariant, mode: RecommendationMode, places: Omit<PlaceStop, 'id'>[], expected: string) => RecommendationApplyResult
  undoRecommendation: (tripId: string, dayId: string, plan: PlanVariant, undo: RecommendationUndo) => boolean
  addSaved: (tripId: string, item: Omit<SavedItem, 'id' | 'votes'>) => void
  saveDecision: (tripId: string, candidate: DecisionCandidate, preferences: DecisionPreferences, label: string, choose: boolean, boardTitle: string) => string | null
  updateSaved: (tripId: string, itemId: string, patch: Partial<SavedItem>) => void
  removeSaved: (tripId: string, itemId: string) => void
  toggleVote: (tripId: string, itemId: string, memberId: string) => void
  addCompareBoard: (tripId: string, board: Omit<CompareBoard, 'id'>) => void
  updateCompareBoard: (tripId: string, id: string, patch: Partial<CompareBoard>) => void
  removeCompareBoard: (tripId: string, id: string) => void
  addBooking: (tripId: string, item: Omit<Booking, 'id'>) => void
  updateBooking: (tripId: string, id: string, patch: Partial<Booking>) => void
  removeBooking: (tripId: string, id: string) => void
  addExpense: (tripId: string, item: Omit<Expense, 'id'>) => void
  updateExpense: (tripId: string, id: string, patch: Partial<Expense>) => void
  removeExpense: (tripId: string, id: string) => void
  recordSettlement: (tripId: string, transfer: { from: string; to: string; amount: number }) => boolean
  undoSettlement: (tripId: string, id: string) => void
  removeGift: (tripId: string, id: string) => void
  addGift: (tripId: string, item: Omit<GiftItem, 'id'>) => void
  updateGift: (tripId: string, id: string, patch: Partial<GiftItem>) => void
  patchDaysWeather: (tripId: string, byKey: Record<string, WeatherSnap>, fetchedAt: string) => void
  resetDemo: () => void
}

/** A new stop goes in time order: before the first stop that starts later, else at the end. */
export function insertByTime(places: PlaceStop[], place: PlaceStop) {
  const { time } = place
  const at = time ? places.findIndex((other) => Boolean(other.time && other.time > time)) : -1
  return at < 0 ? [...places, place] : [...places.slice(0, at), place, ...places.slice(at)]
}

/** The sample trip is written for 25 Sept 2026; a fresh install gets the next one that has not started yet. */
export function upcomingSample(trip: Trip, today = toISODate(new Date())): Trip {
  let year = Number(today.slice(0, 4))
  if (`${year}${trip.startDate.slice(4)}` < today) year++
  if (year <= 2026) return trip
  const moved = JSON.parse(JSON.stringify(trip).replace(/"2026-(09-2[5-9]|09-30|10-\d\d)/g, `"${year}-$1`)) as Trip
  return { ...moved, name: trip.name.replace('2026', String(year)) }
}

function seed(locale?: string): Trip[] {
  return [localizeSample(upcomingSample(japanTrip()), locale), localizeSample(oceanRoadTrip(), locale)]
}

// Older copies of the sample wrote the nights into the hotel name (「× 3」) with no check-out date,
// so Overview could not count covered nights. Give those untouched sample bookings their dates.
const SAMPLE_HOTEL_FIX: Record<string, { from: string; name: string; checkout: string }> = {
  'bk-3': { from: 'Hotel Gracery Shinjuku × 3', name: 'Hotel Gracery Shinjuku', checkout: '2026-09-28' },
  'bk-4': { from: 'Kyoto Resol × 3', name: 'Hotel Resol Kyoto Shijo', checkout: '2026-10-02' },
  'bk-5': { from: 'Cross Hotel Osaka × 2', name: 'Cross Hotel Osaka', checkout: '2026-10-04' },
}

function sampleHotelCheckout(booking: Trip['bookings'][number]) {
  const fix = SAMPLE_HOTEL_FIX[booking.id]
  return fix && booking.name === fix.from && !booking.checkout ? { ...booking, name: fix.name, checkout: fix.checkout } : booking
}

// Sample hotels saved before the vote was grouped by city get their city (12-03).
const SAMPLE_HOTEL_CITY: Record<string, string> = { 'sv-h1': 'Tokyo', 'sv-h2': 'Tokyo', 'sv-h3': 'Kyoto', 'sv-h4': 'Osaka' }

function sampleSavedCity(item: Trip['saved'][number]) {
  const city = SAMPLE_HOTEL_CITY[item.id]
  return city && item.kind === 'hotel' && !item.meta?.city ? { ...item, meta: { ...item.meta, city } } : item
}

// The sample's expenses predate paid tickets counting in the budget; tie them to their tickets so they are not counted twice (12-29).
const SAMPLE_EXPENSE_LINK: Record<string, { booking: string; from: number; amount: number }> = {
  'ex-1': { booking: 'bk-1', from: 1258, amount: 629 },
  'ex-2': { booking: 'bk-3', from: 804, amount: 804 },
  'ex-3': { booking: 'bk-6', from: 36, amount: 36 },
}

export function linkSampleExpenses(trip: Trip): Trip['expenses'] {
  return trip.expenses.map((expense) => {
    const link = SAMPLE_EXPENSE_LINK[expense.id]
    if (!link || expense.bookingId || expense.amount !== link.from || !trip.bookings.some((booking) => booking.id === link.booking)) return expense
    return { ...expense, bookingId: link.booking, amount: link.amount }
  })
}

function migratePersisted(state: unknown) {
  const stored = state as Partial<AppState>
  const safeProfile = stored.profile && typeof stored.profile === 'object' ? { ...stored.profile as unknown as Record<string, unknown> } : {}
  for (const key of ['llmKey', 'llmUrl', 'llmModel', 'decisionApiUrl']) delete safeProfile[key]
  const locale = typeof safeProfile.locale === 'string' ? safeProfile.locale : undefined
  if (!Array.isArray(stored.trips)) return { ...stored, profile: safeProfile, trips: seed(locale) }
  return {
    ...stored,
    profile: safeProfile,
    trips: stored.trips
      .filter((trip) => trip.id !== 'template-bali')
      .map((trip) =>
        trip.id === 'template-gor' && trip.template ? localizeSample(oceanRoadTrip(), locale) : trip.id === 'japan-2026'
          ? { ...trip, compares: trip.compares.filter((board) => board.id !== 'cmp-hotel-osa'), bookings: trip.bookings.map(sampleHotelCheckout), saved: trip.saved.map(sampleSavedCity), expenses: linkSampleExpenses(trip) }
          : trip,
      ),
  }
}

function patchTrip(trips: Trip[], id: string, fn: (t: Trip) => Trip): Trip[] {
  return trips.map((t) => (t.id === id && canEditTrip(id) ? fn(t) : t))
}

function patchDay(trip: Trip, dayId: string, fn: (d: DayPlan) => DayPlan): Trip {
  return { ...trip, days: trip.days.map((d) => (d.id === dayId ? fn(d) : d)) }
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      profile: {
        name: '',
        homeCity: 'Melbourne',
        homeCurrency: 'AUD',
        themePref: 'auto',
        locale: 'zh',
      },
      trips: seed(),
      footprints: EMPTY_FOOTPRINTS,
      toggleWish: (key) => { const f = get().footprints; set({ footprints: { ...f, wish: toggled(f.wish, key) } }) },
      toggleBeen: (key) => { const f = get().footprints; set({ footprints: { ...f, been: toggled(f.been, key) } }) },
      addCustomPlace: (name, mark) => {
        const f = get().footprints
        const clean = name.trim().slice(0, 80)
        const id = customKey(clean)
        const custom = f.custom.some((place) => place.id === id) ? f.custom : [{ id, name: clean, addedAt: new Date().toISOString() }, ...f.custom]
        const list = f[mark].includes(id) ? f[mark] : [...f[mark], id]
        set({ footprints: { ...f, custom, [mark]: list } })
        return id
      },
      removeCustomPlace: (id) => {
        const f = get().footprints
        const coords = { ...f.coords }
        delete coords[id]
        set({ footprints: { custom: f.custom.filter((place) => place.id !== id), wish: f.wish.filter((key) => key !== id), been: f.been.filter((key) => key !== id), coords } })
      },
      setPlaceCoords: (key, coords) => { const f = get().footprints; set({ footprints: { ...f, coords: { ...f.coords, [key]: coords } } }) },
      setProfile: (p) => {
        const before = get().profile.locale
        const profile = { ...get().profile, ...p }
        // Switching language also switches the built-in sample trips' text (only strings that are still the originals).
        const trips = p.locale && p.locale !== before ? get().trips.map((trip) => (SAMPLE_TRIP_IDS.has(trip.id) ? localizeSample(trip, p.locale) : trip)) : get().trips
        set({ profile, trips })
      },
      createTrip: (draft) => {
        const id = uid()
        const members = completeMemberNames(draft.members, draft.travellers, (n) => translate(resolveLocale(get().profile.locale), 'members.placeholder', { n })).map((name, i) => ({
          id: i === 0 ? 'me' : uid(),
          name,
          role: i === 0 ? ('owner' as const) : ('editor' as const),
          color: ['#D989A0', '#3E8EBE', '#6B8F71', '#E8C36A'][i % 4],
        }))
        const travellers = Math.max(draft.travellers, members.length)
        const dest0 = draft.destinations[0] || draft.origin
        const destinationDays = draft.destinationDays || []
        const days: DayPlan[] = eachDate(draft.startDate, draft.endDate).map((date, index) => ({
          id: uid(),
          date,
          city: cityForDay(draft.destinations, destinationDays, index) || dest0,
          stay: '',
          transportMode: draft.transportModes[0] || 'mixed',
          weather: {
            condition: 'sunny',
            tMin: 16,
            tMax: 24,
            rainProb: 20,
            summary: '',
            source: 'placeholder',
          },
          planA: [],
          planB: [],
          activePlan: 'A',
        }))
        const trip: Trip = {
          id,
          name: draft.name,
          origin: draft.origin,
          destinations: draft.destinations,
          startDate: draft.startDate,
          endDate: draft.endDate,
          travellers,
          members: members.length ? members : [{ id: 'me', name: 'Me', role: 'owner', color: '#D989A0' }],
          budgetPerPerson: draft.budgetPerPerson,
          totalBudget: draft.budgetPerPerson * travellers,
          homeCurrency: draft.homeCurrency,
          theme: draft.theme,
          cover: draft.theme,
          transportModes: draft.transportModes,
          days,
          saved: [],
          compares: [],
          bookings: [],
          budget: emptyBudget(draft.budgetPerPerson * travellers),
          expenses: [],
          gifts: [],
          packing: emptyPacking({ days } as Trip),
          notes: '',
          share: { visibility: 'private' },
          createdAt: new Date().toISOString().slice(0, 10),
        }
        set({ trips: [trip, ...get().trips] })
        return id
      },
      updateTrip: (id, patch) => { const session = useShared.getState().sessions[id]; const previous = get().trips.find((trip) => trip.id === id); if (session && session.role !== 'owner' && (patch.members && JSON.stringify(patch.members) !== JSON.stringify(previous?.members) || patch.travellers !== undefined && patch.travellers !== previous?.travellers)) return; set({ trips: patchTrip(get().trips, id, (t) => ({ ...t, ...patch })) }) },
      deleteTrip: (id) => { if (canEditTrip(id)) { useShared.getState().disconnect(id); set({ trips: get().trips.filter((t) => t.id !== id) }) } },
      cloneTrip: (id, asMine = true, startDate) => {
        const src = get().trips.find((t) => t.id === id)
        if (!src) return id
        const copy = copyJSON(src)
        copy.id = uid()
        copy.template = false
        copy.share = { visibility: 'private' }
        copy.createdAt = new Date().toISOString().slice(0, 10)
        if (asMine) copy.name = copy.name.replace(/（模板）$/, '') + ' 副本'
        const remap = (p: PlaceStop) => ({ ...p, id: uid() })
        copy.days = copy.days.map((d) => ({
          ...d,
          id: uid(),
          planA: d.planA.map(remap),
          planB: d.planB.map(remap),
        }))
        if (copy.packing) {
          copy.packing = {
            ...copy.packing,
            items: copy.packing.items.map((it) => ({ ...it, id: uid() })),
          }
        }
        let result = copy
        if (startDate) {
          const draft = scheduleDraft(copy)
          const next = rescheduleTrip(copy, { ...draft, startDate, endDate: shiftDate(startDate, copy.days.length - 1) })
          if (!next.ok) return id
          result = next.trip
        }
        set({ trips: [result, ...get().trips] })
        return result.id
      },
      cloneDay: (tripId, dayId, targetTripId) => {
        const src = get().trips.find((t) => t.id === tripId)?.days.find((d) => d.id === dayId)
        if (!src) return
        const cloned: DayPlan = {
          ...copyJSON(src),
          id: uid(),
          planA: src.planA.map((p) => ({ ...p, id: uid() })),
          planB: src.planB.map((p) => ({ ...p, id: uid() })),
        }
        set({
          trips: patchTrip(get().trips, targetTripId, (t) => ({ ...t, days: [...t.days, cloned] })),
        })
      },
      addDayPlace: (tripId, dayId, plan, place) => {
        const id = uid()
        set({
          trips: patchTrip(get().trips, tripId, (t) =>
            patchDay(t, dayId, (d) => {
              const key = plan === 'A' ? 'planA' : 'planB'
              return { ...d, [key]: insertByTime(d[key], { ...place, id }) }
            }),
          ),
        })
        return id
      },
      scheduleSaved: (tripId, savedId, dayId, time, checkout) => {
        const trip = get().trips.find((item) => item.id === tripId)
        const saved = trip?.saved.find((item) => item.id === savedId)
        const day = trip?.days.find((item) => item.id === dayId)
        if (!canEditTrip(tripId) || !trip || !saved || !day || !['hotel', 'restaurant', 'place', 'activity', 'souvenir'].includes(saved.kind)) return null
        if (saved.kind === 'hotel') {
          if (!checkout || !trip.days.some((item) => item.date === checkout) || checkout <= day.date) return null
          const existing = trip.bookings.find((item) => item.sourceSavedId === savedId && (item.date === day.date || !item.date && item.status === 'need') && item.status !== 'cancelled' && item.status !== 'refunded')
          if (existing && (existing.status === 'booked' || existing.status === 'paid') && existing.checkout !== checkout) return null
          const booking: Booking = { ...existing, id: existing?.id || uid(), kind: 'hotel', name: saved.name, status: existing?.status || 'need', date: day.date, checkout, url: saved.url, cost: existing?.cost, costFromSaved: existing?.costFromSaved ?? !existing?.cost, notes: existing?.notes || saved.notes, sourceSavedId: savedId }
          const next = reconcileBookingLinks({ ...trip, bookings: existing ? trip.bookings.map((item) => item.id === existing.id ? booking : item) : [...trip.bookings, booking],
            saved: trip.saved.map((item) => item.id === savedId && item.status !== 'booked' ? { ...item, status: 'chosen' as const } : item),
            days: trip.days.map((item) => item.date >= day.date && item.date < checkout ? { ...item, stay: saved.name, stayBookingId: booking.id } : item),
          })
          set({ trips: patchTrip(get().trips, tripId, () => next) })
          return booking.id
        }
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null
        const key = day.activePlan === 'A' ? 'planA' : 'planB'
        const duplicate = day[key].find((place) => place.sourceSavedId === savedId)
        if (duplicate) return duplicate.id
        const id = uid()
        const place: PlaceStop = { id, sourceSavedId: savedId, name: saved.name, time, category: saved.kind === 'restaurant' ? '餐饮' : saved.kind === 'souvenir' ? '购物' : saved.kind === 'activity' ? '活动' : '景点', setting: saved.kind === 'restaurant' ? 'indoor' : 'mixed', notes: saved.notes, transportToNext: day.transportMode, cost: saved.price ? { ...saved.price, status: 'estimated' } : undefined }
        set({ trips: patchTrip(get().trips, tripId, () => reconcileBookingLinks(patchDay(trip, dayId, (item) => ({ ...item, [key]: insertByTime(item[key], place) })))) })
        return id
      },
      updatePlace: (tripId, dayId, plan, placeId, patch) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) =>
            patchDay(t, dayId, (d) => {
              const key = plan === 'A' ? 'planA' : 'planB'
              return { ...d, [key]: d[key].map((p) => (p.id === placeId ? { ...p, ...patch } : p)) }
            }),
          ),
        }),
      removePlace: (tripId, dayId, plan, placeId) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) =>
            patchDay(t, dayId, (d) => {
              const key = plan === 'A' ? 'planA' : 'planB'
              return { ...d, [key]: d[key].filter((p) => p.id !== placeId) }
            }),
          ),
        }),
      reorderPlaces: (tripId, dayId, plan, ids) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) =>
            patchDay(t, dayId, (d) => {
              const key = plan === 'A' ? 'planA' : 'planB'
              const map = new Map(d[key].map((p) => [p.id, p]))
              return { ...d, [key]: ids.map((id) => map.get(id)!).filter(Boolean) }
            }),
          ),
        }),
      setActivePlan: (tripId, dayId, plan) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) => patchDay(t, dayId, (d) => ({ ...d, activePlan: plan }))),
        }),
      replacePlaces: (tripId, dayId, plan, places) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) =>
            patchDay(t, dayId, (d) => ({ ...d, [plan === 'A' ? 'planA' : 'planB']: places })),
          ),
        }),
      applyRecommendation: (tripId, dayId, plan, mode, places, expected) => {
        const trip = get().trips.find((item) => item.id === tripId)
        const day = trip?.days.find((item) => item.id === dayId)
        const key = plan === 'A' ? 'planA' : 'planB'
        if (!canEditTrip(tripId) || !day || day.activePlan !== plan || planFingerprint(day[key]) !== expected) return { ok: false, reason: 'changed' }
        if (mode === 'replace' && hasTravelRecord(day[key])) return { ok: false, reason: 'protected' }
        if (!places.length) return { ok: false, reason: 'empty' }
        const next = prepareRecommendation(day[key], places, mode)
        const count = mode === 'append' ? next.length - day[key].length : next.length
        if (!count) return { ok: false, reason: 'empty' }
        const undo = { before: day[key], after: planFingerprint(next) }
        set({ trips: patchTrip(get().trips, tripId, (t) => patchDay(t, dayId, (d) => ({ ...d, [key]: next }))) })
        return { ok: true, count, undo }
      },
      undoRecommendation: (tripId, dayId, plan, undo) => {
        const day = get().trips.find((item) => item.id === tripId)?.days.find((item) => item.id === dayId)
        const key = plan === 'A' ? 'planA' : 'planB'
        if (!canEditTrip(tripId) || !day || day.activePlan !== plan || planFingerprint(day[key]) !== undo.after) return false
        set({ trips: patchTrip(get().trips, tripId, (t) => patchDay(t, dayId, (d) => ({ ...d, [key]: undo.before }))) })
        return true
      },
      addSaved: (tripId, item) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) => ({
            ...t,
            saved: [...t.saved, { ...item, id: uid(), votes: {} }],
          })),
        }),
      saveDecision: (tripId, candidate, preferences, label, choose, boardTitle) => {
        const trip = get().trips.find((entry) => entry.id === tripId)
        if (!trip || !canEditTrip(tripId)) return 'trip'
        const result = selectDecision(trip, candidate, preferences, label, choose, boardTitle)
        if ('error' in result) return result.error
        set({ trips: get().trips.map((entry) => entry.id === tripId ? reconcileBookingLinks(result.trip) : entry) })
        return null
      },
      updateSaved: (tripId, itemId, patch) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) => reconcileBookingLinks({
            ...t,
            saved: t.saved.map((s) => (s.id === itemId ? { ...s, ...patch } : s)),
          })),
        }),
      removeSaved: (tripId, itemId) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) => ({
            ...t,
            saved: t.saved.filter((s) => s.id !== itemId),
            mealSelections: t.mealSelections?.filter((meal) => meal.savedId !== itemId),
            compares: t.compares.map((board) => ({
              ...board,
              itemIds: board.itemIds.filter((id) => id !== itemId),
            })),
          })),
        }),
      toggleVote: (tripId, itemId, memberId) => {
        const session = useShared.getState().sessions[tripId]
        if (session) { if (session.memberId === memberId) session.vote?.(itemId); return }
        set({
          trips: patchTrip(get().trips, tripId, (t) => ({
            ...t,
            saved: t.saved.map((s) => {
              if (s.id !== itemId) return s
              const next = { ...s.votes }
              next[memberId] = !next[memberId]
              return { ...s, votes: next }
            }),
          })),
        })
      },
      addCompareBoard: (tripId, board) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) => ({
            ...t,
            compares: [...t.compares, { ...board, id: uid() }],
          })),
        }),
      updateCompareBoard: (tripId, id, patch) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) => ({
            ...t,
            compares: t.compares.map((board) => (board.id === id ? { ...board, ...patch } : board)),
          })),
        }),
      removeCompareBoard: (tripId, id) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) => ({
            ...t,
            compares: t.compares.filter((board) => board.id !== id),
          })),
        }),
      addBooking: (tripId, item) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) => reconcileBookingLinks({
            ...t,
            bookings: [...t.bookings, { ...item, id: uid() }],
          })),
        }),
      updateBooking: (tripId, id, patch) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) => reconcileBookingLinks({
            ...t,
            bookings: t.bookings.map((b) => (b.id === id ? { ...b, ...patch, costFromSaved: Object.hasOwn(patch, 'cost') && JSON.stringify(patch.cost) !== JSON.stringify(b.cost) ? false : b.costFromSaved } : b)),
          })),
        }),
      removeBooking: (tripId, id) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) => reconcileBookingLinks({
            ...t,
            bookings: t.bookings.filter((booking) => booking.id !== id),
            saved: t.saved.map((item) => item.status === 'booked' && t.bookings.some((booking) => booking.id === id && booking.sourceSavedId === item.id) ? { ...item, status: 'chosen' as const } : item),
          })),
        }),
      addExpense: (tripId, item) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) => ({
            ...t,
            expenses: [...t.expenses, { ...item, id: uid() }],
          })),
        }),
      updateExpense: (tripId, id, patch) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) => ({
            ...t,
            expenses: t.expenses.map((expense) => (expense.id === id ? { ...expense, ...patch } : expense)),
          })),
        }),
      removeExpense: (tripId, id) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) => ({
            ...t,
            expenses: t.expenses.filter((e) => e.id !== id),
          })),
        }),
      recordSettlement: (tripId, transfer) => {
        const trip = get().trips.find((item) => item.id === tripId)
        const current = trip && settle(trip).transfers.find((entry) => entry.from === transfer.from && entry.to === transfer.to && Math.abs(entry.amount - transfer.amount) < 0.005)
        if (!trip || !current || !canEditTrip(tripId)) return false
        set({ trips: patchTrip(get().trips, tripId, (item) => ({ ...item, settlements: [...(item.settlements || []), { ...current, id: uid(), currency: item.homeCurrency, settledAt: new Date().toISOString() }] })) })
        return true
      },
      undoSettlement: (tripId, id) => set({ trips: patchTrip(get().trips, tripId, (trip) => ({ ...trip, settlements: trip.settlements?.filter((entry) => entry.id !== id) })) }),
      removeGift: (tripId, id) => set({ trips: patchTrip(get().trips, tripId, (trip) => ({ ...trip, gifts: trip.gifts.filter((entry) => entry.id !== id) })) }),
      addGift: (tripId, item) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) => ({
            ...t,
            gifts: [...t.gifts, { ...item, id: uid() }],
          })),
        }),
      updateGift: (tripId, id, patch) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) => ({
            ...t,
            gifts: t.gifts.map((g) => (g.id === id ? { ...g, ...patch } : g)),
          })),
        }),
      patchDaysWeather: (tripId, byKey, fetchedAt) =>
        set({
          trips: patchTrip(get().trips, tripId, (t) => ({
            ...t,
            weatherUpdatedAt: fetchedAt,
            days: t.days.map((d) => {
              const snap = byKey[`${d.date}|${d.city}`]
              return snap ? { ...d, weather: snap } : d
            }),
          })),
        }),
      resetDemo: () => set({ trips: seed(get().profile.locale) }),
    }),
    {
      name: 'boomvoy-v1',
      version: 7,
      storage: createJSONStorage(() => localStorage),
      migrate: migratePersisted,
    },
  ),
)

export function useTrip(id?: string) {
  return useApp((s) => s.trips.find((t) => t.id === id))
}

/** Keep memory and persisted state together if localStorage rejects a large replacement. */
export function replaceTravelData(next: Pick<AppState, 'profile' | 'trips'>) {
  const previous = useApp.getState()
  try {
    useApp.setState(next)
  } catch (error) {
    try {
      useApp.setState({ profile: previous.profile, trips: previous.trips })
    } catch { /* the previous persisted value remains the recovery source on reload */ }
    throw error
  }
}

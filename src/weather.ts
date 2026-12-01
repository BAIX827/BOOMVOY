import { useEffect, useState } from 'react'
import { nominatimFetch } from './nominatim'
import type { Trip, WeatherCondition, WeatherSnap } from './types'
import { toISODate } from './lib'
import { useApp } from './store'
import { resolveLocale, t, type Locale } from './i18n'
import { RequestCache } from './requestCache'
import { ILLUSTRATION_DESTINATIONS } from './illustrationDestinations'
import { normalizeDestination } from './illustrationCatalog'

type CityLocation = { lat: number; lng: number }
const cityCache = new RequestCache<CityLocation>({ ttlMs: 30 * 24 * 60 * 60 * 1000, maxEntries: 160 })
const forecastCache = new RequestCache<Record<string, WeatherSnap>>({ ttlMs: 30 * 60 * 1000, maxEntries: 240 })
const archiveCache = new RequestCache<Record<string, WeatherSnap>>({ ttlMs: 24 * 60 * 60 * 1000, maxEntries: 240 })

const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/

/** Atlas cities carry a Chinese and an English name; map 东京 → Tokyo so the weather lookup gets the real city. */
function atlasEnglishName(input: string) {
  const name = normalizeDestination(input)
  const hit = ILLUSTRATION_DESTINATIONS.find((entry) => entry.kind === 'cities' && [entry.city, entry.name.en, ...entry.name.zh.split(/[／/]/)].some((alias) => normalizeDestination(alias) === name))
  return hit?.city
}

/** Open-Meteo's geocoder matches Chinese names to the wrong places (东京 → a village in Jiangsu, 伦敦 → London, Ontario), so non-Latin names go through Nominatim. */
async function nominatimCity(input: string) {
  const res = await nominatimFetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(input)}`)
  if (!res.ok) return null
  const hit = (await res.json())?.[0]
  const lat = Number(hit?.lat)
  const lng = Number(hit?.lon)
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null
}

export async function geocodeCity(city: string, locale: Locale = 'zh') {
  const raw = city.trim()
  if (!raw) throw new Error(t(locale, 'wx.cityFail'))
  const input = atlasEnglishName(raw) || raw
  if (CJK.test(input)) {
    return cityCache.getOrCreate(`nominatim|${input}`, async () => {
      const hit = await nominatimCity(input)
      if (!hit) throw new Error(t(locale, 'wx.noCity', { city: raw }))
      return hit
    })
  }
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(input)}&count=1&language=en`
  return cityCache.getOrCreate(url, async () => {
    const res = await fetch(url)
    if (!res.ok) throw new Error(t(locale, 'wx.cityFail'))
    const data = await res.json()
    const hit = data.results?.[0]
    if (!hit || !Number.isFinite(hit.latitude) || !Number.isFinite(hit.longitude)) throw new Error(t(locale, 'wx.noCity', { city: raw }))
    return { lat: hit.latitude as number, lng: hit.longitude as number }
  })
}

function wmoCondition(code: number): WeatherCondition {
  if (code <= 1) return 'sunny'
  if (code <= 3 || code === 45 || code === 48) return 'cloudy'
  if (code >= 95) return 'storm'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if (code >= 51) return 'rain'
  return 'cloudy'
}

function shiftYear(iso: string, years: number) {
  const d = new Date(iso + 'T00:00:00')
  d.setFullYear(d.getFullYear() + years)
  return toISODate(d)
}

function addDays(iso: string, n: number) {
  const d = new Date(iso + 'T00:00:00')
  d.setDate(d.getDate() + n)
  return toISODate(d)
}

type Daily = {
  time: string[]
  weather_code?: number[]
  temperature_2m_max?: number[]
  temperature_2m_min?: number[]
  precipitation_probability_max?: number[]
  precipitation_sum?: number[]
}

function snapsFromDaily(daily: Daily, source: 'seasonal' | 'archive' | 'forecast', locale: Locale): Record<string, WeatherSnap> {
  const out: Record<string, WeatherSnap> = {}
  daily.time.forEach((date, i) => {
    const code = daily.weather_code?.[i] ?? 2
    const tMax = Math.round(daily.temperature_2m_max?.[i] ?? 22)
    const tMin = Math.round(daily.temperature_2m_min?.[i] ?? 16)
    const rainProbKnown = source === 'forecast' && Number.isFinite(daily.precipitation_probability_max?.[i])
    const rainProb = source === 'forecast' ? daily.precipitation_probability_max?.[i] ?? 0 : 0
    const precipMm = Math.round(daily.precipitation_sum?.[i] ?? 0)
    out[date] = {
      condition: wmoCondition(code),
      tMin,
      tMax,
      rainProb: Math.round(rainProb),
      rainProbKnown,
      precipMm,
      source,
      summary: t(locale, source === 'seasonal' ? 'wx.seasonal' : source === 'archive' ? 'wx.archiveSummary' : rainProbKnown ? 'wx.forecast' : 'wx.forecastWithoutRain', {
        min: tMin,
        max: tMax,
        mm: precipMm,
        rain: Math.round(rainProb),
      }),
    }
  })
  return out
}

async function forecastRange(lat: number, lng: number, start: string, end: string, locale: Locale, force: boolean) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum&timezone=auto&start_date=${start}&end_date=${end}`
  const key = `${locale}|${url}`
  const load = async () => {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Weather API ${res.status}`)
    const data = await res.json()
    if (!data.daily?.time) throw new Error('Invalid weather response')
    return snapsFromDaily(data.daily, 'forecast', locale)
  }
  return force ? forecastCache.refresh(key, load) : forecastCache.getOrCreate(key, load)
}

async function archiveRange(lat: number, lng: number, start: string, end: string, seasonal: boolean, locale: Locale, force: boolean) {
  const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lng}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto&start_date=${start}&end_date=${end}`
  const key = `${seasonal}|${locale}|${url}`
  const load = async () => {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Weather archive API ${res.status}`)
    const data = await res.json()
    if (!data.daily?.time) throw new Error('Invalid weather archive response')
    return snapsFromDaily(data.daily, seasonal ? 'seasonal' : 'archive', locale)
  }
  return force ? archiveCache.refresh(key, load) : archiveCache.getOrCreate(key, load)
}

export async function weatherForCity(city: string, dates: string[], locale: Locale = 'zh', force = false) {
  if (!dates.length) return {} as Record<string, WeatherSnap>
  const loc = await geocodeCity(city, locale)
  const sorted = [...dates].sort()
  const today = toISODate(new Date())
  const forecastHorizon = addDays(today, 15)
  const near = sorted.filter((d) => d >= today && d <= forecastHorizon)
  const far = sorted.filter((d) => d > forecastHorizon)
  const past = sorted.filter((d) => d < today)
  const out: Record<string, WeatherSnap> = {}
  if (near.length) Object.assign(out, await forecastRange(loc.lat, loc.lng, near[0], near[near.length - 1], locale, force))
  if (far.length) {
    const analog = await archiveRange(loc.lat, loc.lng, shiftYear(far[0], -1), shiftYear(far[far.length - 1], -1), true, locale, force)
    Object.entries(analog).forEach(([date, snap]) => {
      out[shiftYear(date, 1)] = snap
    })
  }
  if (past.length) Object.assign(out, await archiveRange(loc.lat, loc.lng, past[0], past[past.length - 1], false, locale, force))
  if (sorted.some((date) => !out[date])) throw new Error('Weather response did not include every requested date')
  return out
}

export async function refreshTripWeather(trip: Trip, force = false, locale: Locale = 'zh') {
  const stamp = trip.weatherUpdatedAt ? Date.parse(trip.weatherUpdatedAt) : 0
  if (!force && stamp && Date.now() - stamp < 6 * 60 * 60 * 1000) return null
  const byCity = new Map<string, string[]>()
  for (const d of trip.days) {
    const list = byCity.get(d.city) || []
    list.push(d.date)
    byCity.set(d.city, list)
  }
  const byKey: Record<string, WeatherSnap> = {}
  let seasonal = false
  const failedCities: string[] = []
  for (const [city, dates] of byCity) {
    try {
      const snaps = await weatherForCity(city, dates, locale, force)
      dates.forEach((date) => {
        const snap = snaps[date]
        if (snap) {
          byKey[`${date}|${city}`] = snap
          if (snap.source === 'seasonal') seasonal = true
        }
      })
    } catch {
      failedCities.push(city)
    }
  }
  if (!Object.keys(byKey).length) {
    if (failedCities.length) throw new Error(t(locale, 'wx.failCities', { cities: failedCities.join(', ') }))
    return null
  }
  return { byKey, fetchedAt: new Date().toISOString(), seasonal, failedCities }
}

export function useLiveWeather(trip: Trip | undefined) {
  const patchDaysWeather = useApp((s) => s.patchDaysWeather)
  const locale = useApp((s) => resolveLocale(s.profile.locale))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [seasonal, setSeasonal] = useState(false)

  useEffect(() => {
    if (!trip) return
    let live = true
    setBusy(true)
    setError('')
    refreshTripWeather(trip, false, locale)
      .then((r) => {
        if (!live || !r) return
        patchDaysWeather(trip.id, r.byKey, r.fetchedAt)
        setSeasonal(r.seasonal)
        if (r.failedCities.length) setError(t(locale, 'wx.partial', { cities: r.failedCities.join(', ') }))
      })
      .catch((e) => {
        if (live) setError(e instanceof Error ? e.message : t(locale, 'wx.fail'))
      })
      .finally(() => {
        if (live) setBusy(false)
      })
    return () => {
      live = false
    }
  }, [trip?.id, trip?.startDate, trip?.endDate, locale, (trip?.days ?? []).map((d) => d.city).join('|')])

  async function refresh() {
    if (!trip) return
    setBusy(true)
    setError('')
    try {
      const r = await refreshTripWeather(trip, true, locale)
      if (r) {
        patchDaysWeather(trip.id, r.byKey, r.fetchedAt)
        setSeasonal(r.seasonal)
        if (r.failedCities.length) setError(t(locale, 'wx.partial', { cities: r.failedCities.join(', ') }))
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t(locale, 'wx.fail'))
    } finally {
      setBusy(false)
    }
  }

  return { busy, error, seasonal, refresh }
}

import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Shell from './Shell'
import TripShell from './TripShell'
import GuideCat from './GuideCat'
import { useT } from './i18n'
import { useApp } from './store'

const loadHome = () => import('./pages/Home')
const Home = lazy(loadHome)
const loadExplore = () => import('./pages/Explore')
const Explore = lazy(loadExplore)
const loadCreateTrip = () => import('./pages/CreateTrip')
const CreateTrip = lazy(loadCreateTrip)
const loadProfile = () => import('./pages/Profile')
const Profile = lazy(loadProfile)
const loadOverview = () => import('./pages/Overview')
const Overview = lazy(loadOverview)
const loadPlan = () => import('./pages/Plan')
const Plan = lazy(loadPlan)
const loadMapPage = () => import('./pages/MapPage')
const MapPage = lazy(loadMapPage)
const loadSaved = () => import('./pages/Saved')
const Saved = lazy(loadSaved)
const loadCompare = () => import('./pages/Compare')
const Compare = lazy(loadCompare)
const loadBookings = () => import('./pages/Bookings')
const Bookings = lazy(loadBookings)
const loadBudget = () => import('./pages/Budget')
const Budget = lazy(loadBudget)
const loadExpenses = () => import('./pages/Expenses')
const Expenses = lazy(loadExpenses)
const loadWeather = () => import('./pages/Weather')
const Weather = lazy(loadWeather)
const loadGroup = () => import('./pages/Group')
const Group = lazy(loadGroup)
const loadNotes = () => import('./pages/Notes')
const Notes = lazy(loadNotes)
const loadJournal = () => import('./pages/Journal')
const Journal = lazy(loadJournal)
const loadPack = () => import('./pages/Pack')
const Pack = lazy(loadPack)
const loadNotebookPage = () => import('./pages/NotebookPage')
const NotebookPage = lazy(loadNotebookPage)
const loadMore = () => import('./pages/More')
const More = lazy(loadMore)
const loadCalendarPage = () => import('./pages/CalendarPage')
const CalendarPage = lazy(loadCalendarPage)
const loadShare = () => import('./pages/Share')
const Share = lazy(loadShare)

// Route chunks load lazily, which left iPad taps waiting 1–3 s on the first visit to each page.
// Fetch them all once the first screen is up, so later navigation is instant.
const ROUTE_CHUNKS = [loadHome, loadExplore, loadCreateTrip, loadProfile, loadOverview, loadPlan, loadMapPage, loadSaved, loadCompare, loadBookings, loadBudget, loadExpenses, loadWeather, loadGroup, loadNotes, loadJournal, loadPack, loadNotebookPage, loadMore, loadCalendarPage, loadShare]
function PreloadRoutes() {
  useEffect(() => {
    const timer = window.setTimeout(() => { for (const load of ROUTE_CHUNKS) void load().catch(() => undefined) }, 800)
    return () => window.clearTimeout(timer)
  }, [])
  return null
}

function LocaleDoc() {
  const { locale, t } = useT()
  useEffect(() => {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en'
    document.title = t('app.title')
  }, [locale, t])
  return null
}

function ThemeDoc() {
  const pref = useApp((s) => s.profile.themePref)
  const theme = pref === 'auto' ? 'cream' : pref
  useEffect(() => {
    const root = document.documentElement
    root.classList.remove('theme-cream', 'theme-ocean', 'theme-forest')
    root.classList.add(`theme-${theme}`)
  }, [theme])
  return null
}

function PagePosition() {
  const { pathname } = useLocation()
  // Primary destinations open at their heading; date and notebook tab changes keep position.
  useEffect(() => { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }) }, [pathname])
  return null
}

export default function App() {
  return (
    <>
      <LocaleDoc />
      <ThemeDoc />
      <PagePosition />
      <PreloadRoutes />
      <GuideCat>
        <Suspense fallback={<RouteLoading />}>
          <Routes>
            <Route element={<Shell />}>
              <Route path="/" element={<Home />} />
              <Route path="/explore" element={<Explore />} />
              <Route path="/new" element={<CreateTrip />} />
              <Route path="/profile" element={<Profile />} />
            </Route>
            <Route path="/trip/:id" element={<TripShell />}>
              <Route index element={<Overview />} />
              <Route path="plan" element={<Plan />} />
              <Route path="map" element={<MapPage />} />
              <Route path="saved" element={<Saved />} />
              <Route path="compare" element={<Compare />} />
              <Route path="bookings" element={<Bookings />} />
              <Route path="budget" element={<Budget />} />
              <Route path="expenses" element={<Expenses />} />
              <Route path="weather" element={<Weather />} />
              <Route path="group" element={<Group />} />
              <Route path="notes" element={<Notes />} />
              <Route path="journal" element={<Journal />} />
              <Route path="pack" element={<Pack />} />
              <Route path="notebook" element={<NotebookPage />} />
              <Route path="more" element={<More />} />
              <Route path="calendar" element={<CalendarPage />} />
            </Route>
            <Route path="/share/:id" element={<Share />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </GuideCat>
    </>
  )
}

function RouteLoading() {
  const { t } = useT()
  return <div className="grid min-h-screen place-items-center text-sm" style={{ color: 'var(--muted)' }}>{t('ui.loading')}</div>
}

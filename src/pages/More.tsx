import { Link, useParams } from 'react-router-dom'
import { useTrip } from '../store'
import { useT } from '../i18n'
import { useTripContext } from '../useTripContext'

const TILES = [
  { to: 'saved', label: 'trip.saved', emoji: '💗', tone: 'bg-peach' },
  { to: 'compare', label: 'trip.compare', emoji: '⚖️', tone: 'bg-butter' },
  { to: 'weather', label: 'trip.weather', emoji: '🌦️', tone: 'bg-sky' },
  { to: 'budget', label: 'trip.budget', emoji: '💰', tone: 'bg-mint' },
  { to: 'expenses', label: 'trip.expenses', emoji: '🧾', tone: 'bg-lav' },
  { to: 'calendar', label: 'k.more.calendar', emoji: '📅', tone: 'bg-sky' },
  { to: 'group', label: 'trip.group', emoji: '👫', tone: 'bg-paper' },
  { to: 'notes', label: 'journey.settings', emoji: '⚙️', tone: 'bg-paper' },
] as const

export default function More() {
  const { id } = useParams()
  const trip = useTrip(id)
  const { t } = useT()
  const { href } = useTripContext(trip)
  if (!trip) return null
  return <div className="k-more">
    <h1 className="k-title">{t('k.more.title')}</h1>
    <div className="k-more-grid">
      {TILES.map(({ to, label, emoji, tone }) => <Link key={to} to={href(to)} className={`k-card k-more-tile ${tone}`}>
        <span className="k-more-emoji" aria-hidden="true">{emoji}</span>
        <strong>{t(label)}</strong>
      </Link>)}
      <Link to={`/share/${trip.id}`} className="k-card k-more-tile bg-butter"><span className="k-more-emoji" aria-hidden="true">📮</span><strong>{t('trip.share')}</strong></Link>
    </div>
  </div>
}

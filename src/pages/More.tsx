import { Link, useParams } from 'react-router-dom'
import { useTrip } from '../store'
import { useT } from '../i18n'
import { useTripContext } from '../useTripContext'

const TILES = [
  { to: 'saved', label: 'trip.saved', hint: 'k.more.saved', emoji: '💗', tone: 'bg-peach' },
  { to: 'compare', label: 'trip.compare', hint: 'k.more.compare', emoji: '⚖️', tone: 'bg-butter' },
  { to: 'weather', label: 'trip.weather', hint: 'k.more.weather', emoji: '🌦️', tone: 'bg-sky' },
  { to: 'budget', label: 'trip.budget', hint: 'k.more.budget', emoji: '💰', tone: 'bg-mint' },
  { to: 'expenses', label: 'trip.expenses', hint: 'k.more.expenses', emoji: '🧾', tone: 'bg-lav' },
  { to: 'calendar', label: 'cal.title', hint: 'k.more.calendar', emoji: '📅', tone: 'bg-sky' },
  { to: 'group', label: 'trip.group', hint: 'k.more.group', emoji: '👫', tone: 'bg-paper' },
  { to: 'notes', label: 'journey.settings', hint: 'k.more.settings', emoji: '⚙️', tone: 'bg-paper' },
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
      {TILES.map(({ to, label, hint, emoji, tone }) => <Link key={to} to={href(to)} className={`k-card k-more-tile ${tone}`}>
        <span className="k-more-emoji" aria-hidden="true">{emoji}</span>
        <span><strong>{t(label)}</strong><small>{t(hint)}</small></span>
      </Link>)}
      <Link to={`/share/${trip.id}`} className="k-card k-more-tile bg-butter"><span className="k-more-emoji" aria-hidden="true">📮</span><span><strong>{t('trip.share')}</strong><small>{t('k.more.share')}</small></span></Link>
    </div>
  </div>
}

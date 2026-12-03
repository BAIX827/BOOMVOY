import { TripInput } from '../TripControls'
import { useParams } from 'react-router-dom'
import { useApp, useTrip } from '../store'
import { money } from '../lib'
import { budgetCategoryActuals, budgetTotals } from '../domain'
import { Progress } from '../ui'
import { namedCat, useT } from '../i18n'

export default function Budget() {
  const { id } = useParams()
  const trip = useTrip(id)
  const updateTrip = useApp((s) => s.updateTrip)
  const { t } = useT()
  if (!trip) return null
  const tot = budgetTotals(trip)
  const cap = trip.totalBudget || tot.estimated
  // Progress shows money actually spent against the budget; estimates always add up to about 100%.
  const percent = cap > 0 ? (tot.paid / cap) * 100 : 0
  const bookedPercent = cap > 0 ? Math.round((tot.booked / cap) * 100) : 0

  return (
    <div className="space-y-5">
      <h1 className="display text-4xl">{t('budget.title')} <span className="text-base font-bold" style={{ color: 'var(--muted)' }}>{trip.homeCurrency}</span></h1>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat label={t('budget.est')} value={money(tot.estimated, trip.homeCurrency)} />
        <Stat label={t('budget.booked')} value={money(tot.booked, trip.homeCurrency)} />
        <Stat label={t('budget.paid')} value={money(tot.paid, trip.homeCurrency)} />
      </div>
      <div className="paper p-5">
        <div className="mb-2 flex justify-between text-sm">
          <span>{t('budget.vs', { money: money(cap, trip.homeCurrency) })}</span>
          <span>{Math.round(percent)}%</span>
        </div>
        <Progress value={percent} />
        <p className="mt-2 text-xs" style={{ color: 'var(--muted)' }}>{t('budget.bookedShare', { n: bookedPercent })}</p>
        <p className="mt-3 text-xs" style={{ color: 'var(--muted)' }}>{t('budget.actualHint')}</p>
        <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>{t('budget.splitHint')}</p>
      </div>
      <div className="space-y-2">
        {trip.budget.map((c) => {
          const actual = budgetCategoryActuals(trip, c.name)
          return (
            <div key={c.id} className="paper p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="font-medium">{namedCat(t, c.name)}</div>
                <div className="text-sm" style={{ color: 'var(--muted)' }}>
                  {t('budget.paidRow', { money: money(actual.paid, trip.homeCurrency) })}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-sm">
                <label>
                  <span className="mb-1 block text-[11px] uppercase tracking-wider" style={{ color: 'var(--muted)' }}>{t('budget.est')}</span>
                  <TripInput
                    className="field"
                    type="number" inputMode="decimal"
                    min={0}
                    max={1_000_000_000_000}
                    step="0.01"
                    value={c.estimated}
                    onChange={(e) => {
                      const estimated = Number(e.target.value)
                      if (!Number.isFinite(estimated) || estimated < 0 || estimated > 1_000_000_000_000) return
                      updateTrip(trip.id, {
                        budget: trip.budget.map((x) => (x.id === c.id ? { ...x, estimated } : x)),
                      })
                    }}
                  />
                </label>
                <ReadOnlyAmount label={t('budget.booked')} value={money(actual.booked, trip.homeCurrency)} />
                <ReadOnlyAmount label={t('budget.paid')} value={money(actual.paid, trip.homeCurrency)} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function ReadOnlyAmount({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="mb-1 block text-[11px] uppercase tracking-wider" style={{ color: 'var(--muted)' }}>{label}</span>
      <div className="flex min-h-[44px] items-center font-medium">{value}</div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="paper min-w-0 p-3 sm:p-4">
      <div className="text-xs sm:text-sm" style={{ color: 'var(--muted)' }}>
        {label}
      </div>
      <div className="display mt-1 truncate text-lg sm:text-3xl">{value}</div>
    </div>
  )
}

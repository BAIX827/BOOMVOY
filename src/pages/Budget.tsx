import { TripInput } from '../TripControls'
import { useParams } from 'react-router-dom'
import { useApp, useTrip } from '../store'
import { money } from '../lib'
import { budgetCategoryActuals, budgetTotals } from '../domain'
import { namedCat, useT } from '../i18n'

export default function Budget() {
  const { id } = useParams()
  const trip = useTrip(id)
  const updateTrip = useApp((s) => s.updateTrip)
  const { t } = useT()
  if (!trip) return null
  const tot = budgetTotals(trip)
  const cap = trip.totalBudget || tot.estimated

  const pct = (value: number, total: number) => (total > 0 ? Math.min(100, Math.max(0, (value / total) * 100)) : 0)
  const left = cap - tot.paid

  return (
    <div className="space-y-4">
      <h1 className="display text-4xl">{t('budget.title')} <span className="text-base font-bold" style={{ color: 'var(--muted)' }}>{trip.homeCurrency}</span></h1>
      <div className="paper p-5">
        <div className="text-sm" style={{ color: 'var(--muted)' }}>{t('budget.paid')}</div>
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <div>
            <span className="budget-hero-num">{money(tot.paid, trip.homeCurrency)}</span>
            <span className="display text-xl" style={{ color: 'var(--muted)' }}> / {money(cap, trip.homeCurrency)}</span>
          </div>
          <div className="pb-1 text-sm font-bold" style={{ color: left < 0 ? 'var(--warn)' : 'var(--muted)' }}>
            {left < 0 ? t('budget.over', { money: money(-left, trip.homeCurrency) }) : t('budget.left', { money: money(left, trip.homeCurrency) })}
          </div>
        </div>
        <div className="budget-bar" role="img" aria-label={`${t('budget.paid')} ${money(tot.paid, trip.homeCurrency)} · ${t('budget.booked')} ${money(tot.booked, trip.homeCurrency)}`}>
          <i className="is-booked" style={{ width: `${pct(tot.booked, cap)}%` }} />
          <i className={tot.paid > cap ? 'is-over' : 'is-paid'} style={{ width: `${pct(tot.paid, cap)}%` }} />
        </div>
        <div className="budget-legend">
          <span><i style={{ background: 'var(--coral-deep)' }} />{t('budget.paid')} {money(tot.paid, trip.homeCurrency)}</span>
          <span><i style={{ background: 'color-mix(in srgb, var(--coral-deep) 35%, white)' }} />{t('budget.booked')} {money(tot.booked, trip.homeCurrency)}</span>
        </div>
      </div>
      <div className="paper budget-list">
        {trip.budget.map((c) => {
          const actual = budgetCategoryActuals(trip, c.name)
          const name = namedCat(t, c.name)
          return (
            <div key={c.id} className="budget-row">
              <div className="font-medium">{name}</div>
              <div className="budget-mini" aria-hidden="true">
                <i className="is-booked" style={{ width: `${pct(actual.booked, c.estimated)}%` }} />
                <i className={actual.paid > c.estimated ? 'is-over' : 'is-paid'} style={{ width: `${pct(actual.paid, c.estimated)}%` }} />
              </div>
              <div className="budget-amount">
                <b>{money(actual.paid, trip.homeCurrency)}</b>
                <span>/</span>
                <TripInput
                  className="field budget-est"
                  aria-label={t('budget.estFor', { name })}
                  type="number" inputMode="decimal"
                  min={0}
                  max={1_000_000_000_000}
                  step="0.01"
                  value={c.estimated}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const estimated = Number(e.target.value)
                    if (!Number.isFinite(estimated) || estimated < 0 || estimated > 1_000_000_000_000) return
                    updateTrip(trip.id, {
                      budget: trip.budget.map((x) => (x.id === c.id ? { ...x, estimated } : x)),
                    })
                  }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

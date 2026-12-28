import { TripButton, TripInput, TripSelect, TripTextarea } from '../TripControls'
import { useAutoRate } from '../exchangeRate'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useApp, useTrip } from '../store'
import { BOOKING_STATUS, KINDS } from '../catalog'
import type { BookingStatus, SavedKind } from '../types'
import { Label, Modal, PopMenu, Tone, toneBg } from '../ui'
import { useTripReadOnly } from '../TripControls'
import { currencyOptions, formatDay, money, safeWebUrl, toISODate } from '../lib'
import BookingSearch from '../BookingSearch'
import { bookingStatusLabel, kindLabel, useT } from '../i18n'
import type { Booking } from '../types'
import { bookingBudgetCategory } from '../domain'

const MAX_AMOUNT = 1_000_000_000_000
const MAX_EXCHANGE_RATE = 1_000_000
const MAX_TEXT_LENGTH = 20_000

function validAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_AMOUNT
}

function validExchangeRate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= MAX_EXCHANGE_RATE
}

function validDate(value: string | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T12:00:00Z`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

export default function Bookings() {
  const { id } = useParams()
  const trip = useTrip(id)
  const { updateBooking, addBooking, removeBooking, addExpense } = useApp()
  const { t, locale } = useT()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Booking | undefined>()
  const readOnly = useTripReadOnly()
  if (!trip) return null

  const groups = Object.keys(KINDS) as SavedKind[]

  return (
    <div>
      <div className="mb-5 flex items-end justify-between">
        <div>
          <h1 className="display text-4xl">{t('book.title')}</h1>
        </div>
        <TripButton className="btn" onClick={() => { setEditing(undefined); setOpen(true) }}>
          {t('book.register')}
        </TripButton>
      </div>



      <div className="space-y-6">
        {groups.map((kind) => {
          const items = trip.bookings.filter((b) => b.kind === kind)
          if (!items.length) return null
          const done = items.filter((b) => b.status === 'booked' || b.status === 'paid').length
          return (
            <section key={kind}>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="display text-2xl">
                  {KINDS[kind].icon} {kindLabel(t, kind)}
                </h2>
                <span className="text-sm" style={{ color: 'var(--muted)' }}>
                  {done}/{items.length}
                </span>
              </div>
              <div className="space-y-2">
                {items.map((b) => {
                  const safeUrl = safeWebUrl(b.url)
                  const expenseCost = b.cost && validAmount(b.cost.amount) && b.cost.currency.length <= 12 ? b.cost : undefined
                  const linked = trip.expenses.some((expense) => expense.bookingId === b.id)
                  const canSync = b.status === 'paid' && !!expenseCost && b.name.length <= MAX_TEXT_LENGTH && !linked
                  const route = splitRoute(b.name)
                  const when = b.date ? formatDay(b.date, locale) + (b.kind === 'hotel' && b.checkout ? ` → ${formatDay(b.checkout, locale)}` : '') : t('book.dateTbd')
                  const setStatus = (st: BookingStatus) => {
                    const needsRate = b.cost && b.cost.currency !== trip.homeCurrency && b.homeAmount == null && b.exchangeRate == null
                    if (needsRate && (st === 'booked' || st === 'paid')) {
                      setEditing({ ...b, status: st })
                      setOpen(true)
                    } else updateBooking(trip.id, b.id, { status: st })
                  }
                  const syncExpense = () => {
                    if (!expenseCost) return
                    addExpense(trip.id, {
                      title: b.name,
                      amount: expenseCost.amount,
                      currency: expenseCost.currency,
                      homeAmount: validAmount(b.homeAmount) ? b.homeAmount : expenseCost.currency === trip.homeCurrency ? expenseCost.amount : undefined,
                      exchangeRate: validExchangeRate(b.exchangeRate) ? b.exchangeRate : undefined,
                      category: bookingBudgetCategory(b.kind),
                      date: validDate(b.date) ? b.date! : toISODate(new Date()),
                      paidBy: trip.members.find((member) => member.id === 'me')?.id || trip.members[0]?.id || '',
                      split: 'equal',
                      excluded: [],
                      status: 'paid',
                      notes: b.notes && b.notes.length <= MAX_TEXT_LENGTH ? b.notes : undefined,
                      bookingId: b.id,
                    })
                  }
                  return <div key={b.id} className="ticket p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 text-sm" style={{ color: 'var(--muted)' }}>
                        {[route?.lead, when].filter(Boolean).join(' · ')}
                      </div>
                      <PopMenu
                        ariaLabel={t('book.changeStatus')}
                        disabled={readOnly}
                        triggerClassName="chip chip-menu"
                        triggerStyle={{ background: toneBg(BOOKING_STATUS[b.status].tone) }}
                        label={<>{bookingStatusLabel(t, b.status)} <span aria-hidden="true">▾</span></>}
                        items={(Object.keys(BOOKING_STATUS) as BookingStatus[]).map((st) => ({ key: st, label: bookingStatusLabel(t, st), active: b.status === st, onSelect: () => setStatus(st) }))}
                      />
                    </div>
                    {route
                      ? <div className="stub-route">{route.from}<span className="stub-arrow" aria-label="→">→</span>{route.to}</div>
                      : <div className="stub-name">{b.name}</div>}
                    {b.date && (b.date < trip.startDate || b.date > trip.endDate || b.checkout && b.checkout > trip.endDate) && <p className="mt-1 text-sm">{t('settings.bookingOutside')}</p>}
                    <div className="stub-tear" aria-hidden="true" />
                    <div className="stub-foot">
                      <div className="stub-foot-meta">
                        {b.confirmation && <div><span>{t('book.confShort')}</span> <b>{b.confirmation}</b></div>}
                        {b.cost && <b>{money(b.cost.amount, b.cost.currency)}</b>}
                        {!b.confirmation && !b.cost && !linked && <TripButton className="link-btn" onClick={() => { setEditing(b); setOpen(true) }}>{t('book.fillIn')}</TripButton>}
                        {linked && <Tone tone="good">{t('book.expenseLinked')}</Tone>}
                      </div>
                      <div className="stub-actions">
                        {safeUrl && (
                          <a className="btn btn-soft px-3 py-1 text-xs no-underline" href={safeUrl} target="_blank" rel="noreferrer">
                            {t('book.openSite')} ↗
                          </a>
                        )}
                        <PopMenu
                          ariaLabel={t('book.moreActions')}
                          disabled={readOnly}
                          triggerClassName="btn btn-ghost btn-more"
                          label="···"
                          items={[
                            { key: 'edit', label: t('book.edit'), onSelect: () => { setEditing(b); setOpen(true) } },
                            ...(canSync ? [{ key: 'sync', label: t('book.toExpense'), onSelect: syncExpense }] : []),
                            { key: 'delete', label: t('book.delete'), danger: true, onSelect: () => removeBooking(trip.id, b.id) },
                          ]}
                        />
                      </div>
                    </div>
                    {b.notes && <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>{b.notes}</p>}
                  </div>
                })}
              </div>
            </section>
          )
        })}
      </div>
      <details className="paper mt-6 p-4" open={trip.bookings.length === 0}><summary className="cursor-pointer text-sm font-medium" data-guide="booking-links">{t('journey.findBookings')}</summary><div className="mt-5"><BookingSearch trip={trip} /></div></details>
      <AddBooking
        key={editing?.id || 'new'}
        open={open}
        initial={editing}
        homeCurrency={trip.homeCurrency}
        onClose={() => setOpen(false)}
        onAdd={(b) => {
          if (editing) updateBooking(trip.id, editing.id, b)
          else addBooking(trip.id, b)
          setOpen(false)
        }}
      />
    </div>
  )
}

function AddBooking({
  open,
  onClose,
  onAdd,
  initial,
  homeCurrency,
}: {
  open: boolean
  onClose: () => void
  onAdd: (b: Omit<Booking, 'id'>) => void
  initial?: Booking
  homeCurrency: string
}) {
  const { t } = useT()
  const [kind, setKind] = useState<SavedKind>(initial?.kind || 'hotel')
  const [name, setName] = useState(initial?.name || '')
  const [url, setUrl] = useState(initial?.url || '')
  const [status, setStatus] = useState<BookingStatus>(initial?.status || 'need')
  const [date, setDate] = useState(initial?.date || '')
  const [checkout, setCheckout] = useState(initial?.checkout || '')
  const [confirmation, setConfirmation] = useState(initial?.confirmation || '')
  const [cost, setCost] = useState(initial?.cost ? String(initial.cost.amount) : '')
  const [currency, setCurrency] = useState(initial?.cost?.currency || homeCurrency)
  const [notes, setNotes] = useState(initial?.notes || '')
  const [rate, setRate] = useState(initial?.exchangeRate ? String(initial.exchangeRate) : '')
  const [error, setError] = useState('')
  const amount = cost.trim() ? Number(cost) : undefined
  const amountValid = amount === undefined || validAmount(amount)
  const needsRate = amount !== undefined && amountValid && currency !== homeCurrency
  const autoRate = useAutoRate(needsRate, currency, homeCurrency, rate, setRate)

  function save() {
    if (!name.trim() || !amountValid || name.length > MAX_TEXT_LENGTH || confirmation.length > MAX_TEXT_LENGTH
      || notes.length > MAX_TEXT_LENGTH || currency.length > 12 || date && !validDate(date) || checkout && !validDate(checkout)) return
    if (kind === 'hotel' && checkout && (!date || checkout <= date)) return setError(t('decision.dateError'))
    const rateValue = rate.trim() ? Number(rate) : undefined
    if (needsRate && !validExchangeRate(rateValue)) return setError(t('book.rateRequired'))
    const exchangeRate = needsRate ? rateValue : amount !== undefined ? 1 : undefined
    const homeAmount = amount !== undefined && exchangeRate !== undefined ? amount * exchangeRate : undefined
    if (homeAmount !== undefined && !validAmount(homeAmount)) return setError(t('book.rateRequired'))
    onAdd({
      kind,
      name: name.trim(),
      status,
      date: date || undefined,
      checkout: kind === 'hotel' ? checkout || undefined : undefined,
      confirmation: confirmation || undefined,
      cost: amount === undefined ? undefined : { amount, currency },
      homeAmount,
      exchangeRate,
      url: safeWebUrl(url.trim()),
      notes: notes || undefined,
      sourceSavedId: initial?.sourceSavedId,
    })
  }
  return (
    <Modal open={open} title={initial ? t('book.editTitle') : t('book.addTitle')} onClose={onClose}>
      <div className="space-y-3">
        <div>
          <Label>{t('book.kind')}</Label>
          <TripSelect className="field" value={kind} onChange={(e) => setKind(e.target.value as SavedKind)}>
            {Object.keys(KINDS).map((k) => (
              <option key={k} value={k}>
                {kindLabel(t, k as SavedKind)}
              </option>
            ))}
          </TripSelect>
        </div>
        <TripInput className="field" maxLength={MAX_TEXT_LENGTH} placeholder={t('book.name')} value={name} onChange={(e) => setName(e.target.value)} />
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label>{t('book.date')}</Label>
            <TripInput className="field" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <Label>{t('book.status')}</Label>
            <TripSelect className="field" value={status} onChange={(e) => setStatus(e.target.value as BookingStatus)}>
              {(Object.keys(BOOKING_STATUS) as BookingStatus[]).map((value) => <option key={value} value={value}>{bookingStatusLabel(t, value)}</option>)}
            </TripSelect>
          </div>
        </div>
        {kind === 'hotel' && <label className="block space-y-2 text-sm"><span>{t('decision.checkout')}</span><TripInput className="field" type="date" value={checkout} onChange={(event) => setCheckout(event.target.value)} /></label>}
        <TripInput className="field" maxLength={MAX_TEXT_LENGTH} placeholder={t('book.confirmation')} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
        <div className="grid grid-cols-2 gap-2">
          <TripInput className="field" type="number" inputMode="decimal" min={0} max={MAX_AMOUNT} step="0.01" placeholder={t('book.cost')} value={cost} onChange={(e) => setCost(e.target.value)} />
          <TripSelect className="field" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {currencyOptions(homeCurrency).map((value) => <option key={value}>{value}</option>)}
          </TripSelect>
        </div>
        {needsRate && (
          <div>
            <Label>{t('aa.rate', { from: currency, to: homeCurrency })}</Label>
            <TripInput className="field" type="number" inputMode="decimal" min="0.000001" max={MAX_EXCHANGE_RATE} step="0.000001" value={rate} onChange={(e) => setRate(e.target.value)} placeholder={t('aa.ratePh')} />
            {autoRate.status !== 'idle' && <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>{autoRate.status === 'loading' ? t('rate.loading') : autoRate.status === 'auto' ? t('rate.auto', { date: autoRate.date || '' }) : t('rate.failed')}</p>}
            {Number(rate) > 0 && <p className="mt-1 text-xs" style={{ color: 'var(--muted)' }}>{currency} {Number(cost).toLocaleString()} ≈ {money(Number(cost) * Number(rate), homeCurrency)}</p>}
          </div>
        )}
        <TripInput className="field" type="url" maxLength={4096} placeholder={t('book.url')} value={url} onChange={(e) => setUrl(e.target.value)} />
        <TripTextarea className="field min-h-[90px]" maxLength={MAX_TEXT_LENGTH} placeholder={t('book.notes')} value={notes} onChange={(e) => setNotes(e.target.value)} />
        {error && <p className="text-sm" style={{ color: 'var(--warn)' }}>{error}</p>}
        <TripButton
          className="btn w-full"
          disabled={!name.trim() || !amountValid}
          onClick={save}
        >
          {initial ? t('book.save') : t('book.add')}
        </TripButton>
      </div>
    </Modal>
  )
}

/** "JQ23 MEL → HND" → lead "JQ23", from MEL, to HND, so the ticket can show the route in large type. */
function splitRoute(name: string) {
  const match = name.match(/^(.*?)\s*\b([A-Z]{3})\s*(?:→|->|–|-)\s*([A-Z]{3})\b\s*(.*)$/)
  if (!match) return undefined
  const lead = [match[1], match[4]].map((part) => part.trim()).filter(Boolean).join(' ')
  return { lead, from: match[2], to: match[3] }
}

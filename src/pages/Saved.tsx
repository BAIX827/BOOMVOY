import { TripButton, TripInput, TripSelect, TripTextarea, useTripReadOnly } from '../TripControls'
import { useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { useApp, useTrip } from '../store'
import { KINDS } from '../catalog'
import type { DecisionStatus, SavedKind, SavedItem } from '../types'
import ScheduleSaved from '../ScheduleSaved'
import { Link } from 'react-router-dom'
import { useTripContext } from '../useTripContext'
import { Label, Modal, PopMenu, toneBg } from '../ui'
import { money, safeWebUrl } from '../lib'
import { kindLabel, statusLabel, useT } from '../i18n'
import { STATUS } from '../catalog'

const kinds: SavedKind[] = ['flight', 'hotel', 'restaurant', 'place', 'activity', 'rental-car', 'souvenir', 'route']
const MAX_AMOUNT = 1_000_000_000_000
const MAX_TEXT_LENGTH = 20_000

export default function Saved() {
  const { id } = useParams()
  const trip = useTrip(id)
  const { addSaved, updateSaved, removeSaved, addCompareBoard, updateCompareBoard } = useApp()
  const { t } = useT()
  const readOnly = useTripReadOnly()
  const [kind, setKind] = useState<SavedKind | 'all'>('all')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<SavedItem | undefined>()
  const [scheduling, setScheduling] = useState<SavedItem | null>(null)
  const { href } = useTripContext(trip)
  if (!trip) return null
  const items = trip.saved.filter((s) => kind === 'all' || s.kind === kind)

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <h1 className="display text-4xl">{t('saved.title')}</h1>
        <TripButton className="btn" onClick={() => { setEditing(undefined); setOpen(true) }}>
          {t('saved.add')}
        </TripButton>
      </div>
      <div className="mb-4 flex gap-2 overflow-auto">
        <FilterChip active={kind === 'all'} onClick={() => setKind('all')}>
          {t('saved.all')}
        </FilterChip>
        {kinds.map((k) => (
          <FilterChip key={k} active={kind === k} onClick={() => setKind(k)}>
            {KINDS[k].icon} {kindLabel(t, k)}
          </FilterChip>
        ))}
      </div>
      {items.length === 0 && <p className="paper p-5 text-sm" role="status" style={{ color: 'var(--muted)' }}>{t('saved.empty')}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {items.map((s) => {
          const safeUrl = safeWebUrl(s.url)
          const board = trip.compares.find((item) => item.kind === s.kind)
          const inCompare = trip.compares.some((item) => item.itemIds.includes(s.id))
          const canSchedule = ['hotel', 'restaurant', 'place', 'activity', 'souvenir'].includes(s.kind)
          const history = (s.priceHistory || []).filter((h) => Number.isFinite(h.amount))
          const change = history.length >= 2 ? history[history.length - 1].amount - history[0].amount : 0
          return <article key={s.id} className="paper flex flex-col p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs" style={{ color: 'var(--muted)' }}>{kindLabel(t, s.kind)}</div>
                <div className="display text-2xl leading-tight">{s.name}</div>
                {s.subtitle && <div className="text-sm" style={{ color: 'var(--muted)' }}>{s.subtitle}</div>}
              </div>
              <PopMenu
                ariaLabel={t('book.changeStatus')}
                disabled={readOnly}
                triggerClassName="chip chip-menu"
                triggerStyle={{ background: toneBg(STATUS[s.status].tone) }}
                label={<>{statusLabel(t, s.status)} <span aria-hidden="true">▾</span></>}
                items={(Object.keys(STATUS) as DecisionStatus[]).map((st) => ({ key: st, label: statusLabel(t, st), active: s.status === st, onSelect: () => updateSaved(trip.id, s.id, { status: st }) }))}
              />
            </div>
            {(s.price || s.rating || history.length >= 2) && (
              <div className="price-trend">
                {s.price && <span className="price-trend-now">{money(s.price.amount, s.price.currency)}</span>}
                {history.length >= 2 && <PriceSpark values={history.map((h) => h.amount)} label={t('saved.price', { history: history.map((h) => `${h.date.slice(5)} ${h.amount}`).join(' → ') })} />}
                <span className="price-trend-note">
                  {[
                    change ? `${change < 0 ? '↓' : '↑'} ${money(Math.abs(change), s.price?.currency || trip.homeCurrency)}` : '',
                    s.watchTarget && s.price ? t('saved.watch', { price: money(s.watchTarget, s.price.currency) }) : '',
                    s.rating ? `⭐ ${s.rating}` : '',
                  ].filter(Boolean).join(' · ')}
                </span>
              </div>
            )}
            {((s.pros && s.pros.length > 0) || (s.cons && s.cons.length > 0)) && (
              <div className="saved-pros">
                {!!s.pros?.length && <div>
                  <div className="saved-pros-head" style={{ color: 'var(--good)' }}>{t('saved.prosHead')}</div>
                  {s.pros.map((p) => <div key={p}>{p}</div>)}
                </div>}
                {!!s.cons?.length && <div>
                  <div className="saved-pros-head" style={{ color: 'var(--warn)' }}>{t('saved.consHead')}</div>
                  {s.cons.map((p) => <div key={p}>{p}</div>)}
                </div>}
              </div>
            )}
            {s.status === 'rejected' && s.rejectReason && (
              <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>
                {t('saved.reject', { reason: s.rejectReason })}
              </p>
            )}
            {s.notes && <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>{s.notes}</p>}
            <div className="mt-auto flex items-center gap-2 pt-3">
              {inCompare
                ? <Link className="btn px-4 py-1 text-sm no-underline" to={href('compare')}>{t('trip.compare')} →</Link>
                : <TripButton
                    className="btn px-4 py-1 text-sm"
                    onClick={() => {
                      if (board) updateCompareBoard(trip.id, board.id, { itemIds: [...board.itemIds, s.id] })
                      else addCompareBoard(trip.id, { kind: s.kind, title: t('compare.autoTitle', { kind: kindLabel(t, s.kind) }), itemIds: [s.id] })
                    }}
                  >
                    {t('saved.addCompare')}
                  </TripButton>}
              {safeUrl && <a className="link-btn" href={safeUrl} target="_blank" rel="noreferrer">{t('saved.open')}</a>}
              <span className="ml-auto">
                <PopMenu
                  ariaLabel={t('book.moreActions')}
                  disabled={readOnly}
                  triggerClassName="btn btn-ghost btn-more"
                  label="···"
                  items={[
                    ...(canSchedule ? [{ key: 'schedule', label: t('journey.schedule'), onSelect: () => setScheduling(s) }] : []),
                    { key: 'edit', label: t('saved.edit'), onSelect: () => { setEditing(s); setOpen(true) } },
                    { key: 'delete', label: t('saved.delete'), danger: true, onSelect: () => removeSaved(trip.id, s.id) },
                  ]}
                />
              </span>
            </div>
          </article>
        })}
      </div>
      {scheduling && <ScheduleSaved key={scheduling.id} trip={trip} item={scheduling} onClose={() => setScheduling(null)} />}
      <SavedEditor
        key={editing?.id || `new-${open}`}
        initial={editing}
        homeCurrency={trip.homeCurrency}
        cities={Array.from(new Set(trip.days.map((day) => day.city).filter(Boolean)))}
        open={open}
        onClose={() => setOpen(false)}
        onAdd={(item) => {
          if (editing) updateSaved(trip.id, editing.id, item)
          else addSaved(trip.id, item)
          setOpen(false)
        }}
      />
    </div>
  )
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <TripButton data-browse className={active ? 'btn whitespace-nowrap' : 'btn btn-ghost whitespace-nowrap'} onClick={onClick}>
      {children}
    </TripButton>
  )
}

export function SavedEditor({
  initial,
  homeCurrency,
  cities,
  open,
  onClose,
  onAdd,
}: {
  initial?: SavedItem
  homeCurrency: string
  cities?: string[]
  open: boolean
  onClose: () => void
  onAdd: (item: Omit<SavedItem, 'id' | 'votes'>) => void
}) {
  const { t } = useT()
  const [kind, setKind] = useState<SavedKind>(initial?.kind || 'hotel')
  const [name, setName] = useState(initial?.name || '')
  const [subtitle, setSubtitle] = useState(initial?.subtitle || '')
  const [price, setPrice] = useState(initial?.price ? String(initial.price.amount) : '')
  const [currency, setCurrency] = useState(initial?.price?.currency || homeCurrency)
  const [meta, setMeta] = useState(initial?.meta || {})
  const [url, setUrl] = useState(initial?.url || '')
  const [notes, setNotes] = useState(initial?.notes || '')
  const amount = price.trim() ? Number(price) : undefined
  const amountValid = amount === undefined || Number.isFinite(amount) && amount >= 0 && amount <= MAX_AMOUNT

  function save() {
    if (!name || !amountValid || name.length > MAX_TEXT_LENGTH || subtitle.length > MAX_TEXT_LENGTH || notes.length > MAX_TEXT_LENGTH) return
    onAdd({
      ...initial,
      kind,
      name,
      subtitle,
      status: initial?.status || 'interested',
      url: safeWebUrl(url.trim()),
      notes,
      meta: { ...meta, ...(initial?.meta?.decisionSource === 'google' ? { decisionSource: 'saved' } : {}) },
      decision: initial?.decision?.source === 'google' ? undefined : initial?.decision,
      price: amount === undefined ? undefined : { amount, currency },
    })
  }

  return (
    <Modal open={open} title={initial ? t('saved.editTitle') : t('saved.add')} onClose={onClose}>
      <div className="space-y-3">
        <div>
          <Label>{t('saved.kind')}</Label>
          <TripSelect className="field" disabled={!!initial} value={kind} onChange={(e) => setKind(e.target.value as SavedKind)}>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {kindLabel(t, k)}
              </option>
            ))}
          </TripSelect>
        </div>
        <TripInput className="field" maxLength={MAX_TEXT_LENGTH} placeholder={t('saved.name')} value={name} onChange={(e) => setName(e.target.value)} />
        <TripInput className="field" maxLength={MAX_TEXT_LENGTH} placeholder={t('saved.extra')} value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
        <TripInput className="field" type="number" inputMode="decimal" min={0} max={MAX_AMOUNT} step="0.01" placeholder={t('saved.pricePh')} value={price} onChange={(e) => setPrice(e.target.value)} />
        <label className="block text-sm">{t('saved.currency')}<TripSelect className="field mt-1" value={currency} onChange={(e) => setCurrency(e.target.value)}>{Array.from(new Set([homeCurrency, 'AUD', 'JPY', 'USD', 'CNY', 'EUR', 'IDR'])).map((value) => <option key={value}>{value}</option>)}</TripSelect></label>
        {kind === 'hotel' && <div className="space-y-3">{!!cities?.length && <label className="block text-sm">{t('saved.city')}<TripSelect className="field mt-1" value={meta.city || ''} onChange={(e) => setMeta({ ...meta, city: e.target.value })}><option value="">{t('group.otherCity')}</option>{cities.map((city) => <option key={city} value={city}>{city}</option>)}</TripSelect></label>}<label className="block text-sm">{t('saved.priceBasis')}<TripSelect className="field mt-1" value={meta.priceBasis || 'total'} onChange={(e) => setMeta({ ...meta, priceBasis: e.target.value })}><option value="total">{t('saved.totalPrice')}</option><option value="night">{t('saved.nightPrice')}</option></TripSelect></label><p className="text-sm">{t('saved.manualFacts')} · {t('saved.metaHint')}</p>{['breakfast', 'parking', 'cancel', 'size'].map((key) => <label key={key} className="block text-sm">{t('compare.' + (key === 'size' ? 'room' : key))}<TripInput className="field mt-1" maxLength={20000} value={meta[key] || ''} onChange={(e) => setMeta({ ...meta, [key]: e.target.value })} /></label>)}</div>}
        <TripInput className="field" type="url" maxLength={4096} placeholder={t('saved.urlPh')} value={url} onChange={(e) => setUrl(e.target.value)} />
        <TripTextarea className="field" maxLength={MAX_TEXT_LENGTH} placeholder={t('saved.notesPh')} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <TripButton
          className="btn w-full"
          disabled={!name || !amountValid}
          onClick={save}
        >
          {initial ? t('saved.updated') : t('saved.save')}
        </TripButton>
      </div>
    </Modal>
  )
}

function PriceSpark({ values, label }: { values: number[]; label: string }) {
  const w = 86, h = 26, pad = 4
  const min = Math.min(...values), max = Math.max(...values)
  const span = max - min || 1
  const pts = values.map((v, i) => [pad + (i * (w - pad * 2)) / (values.length - 1), pad + ((max - v) * (h - pad * 2)) / span])
  const last = pts[pts.length - 1]
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      <title>{label}</title>
      <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--coral-deep)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="3.5" fill="var(--coral-deep)" />
    </svg>
  )
}

import { TripButton, TripInput, TripSelect, useTripReadOnly } from '../TripControls'
import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Luggage, Plus } from 'lucide-react'
import { useApp, useTrip } from '../store'
import type { PackBag, PackCategory, PackItem, PackingState } from '../types'
import {
  PACK_BAGS,
  PACK_CATS,
  FLIGHT_TIPS,
  applyPackingSuggestions,
  applyReturnExtras,
  customPackItem,
  emptyPacking,
  tripDays,
  tripFlies,
  weatherRange,
} from '../packing'
import { Label, PopMenu } from '../ui'
import { useT } from '../i18n'

function itemName(item: PackItem, t: (key: string) => string) {
  if (item.catalogId) {
    const key = `pack.item.${item.catalogId}`
    const label = t(key)
    if (label !== key) return label
  }
  return item.name
}

export default function Pack() {
  const { id } = useParams()
  const trip = useTrip(id)
  const updateTrip = useApp((s) => s.updateTrip)
  const { t } = useT()
  const readOnly = useTripReadOnly()
  const [tipsOpen, setTipsOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [cat, setCat] = useState<PackCategory>('other')
  const [bag, setBag] = useState<PackBag>('suitcase')

  useEffect(() => {
    if (!trip || trip.packing) return
    updateTrip(trip.id, { packing: emptyPacking(trip) })
  }, [trip?.id, trip?.packing, trip, updateTrip])

  const packing = trip?.packing

  const grouped = useMemo(() => {
    if (!packing) return []
    const groups = packing.groupBy === 'category' ? PACK_CATS : PACK_BAGS
    return groups
      .map((g) => ({
        key: g,
        items: packing.items.filter((it) => (packing.groupBy === 'category' ? it.category : it.bag) === g),
      }))
      .filter((g) => g.items.length > 0)
  }, [packing])

  if (!trip || !packing) return null

  const currentTrip = trip
  const list = packing

  function save(next: PackingState) {
    updateTrip(currentTrip.id, { packing: next })
  }

  function patchItem(itemId: string, patch: Partial<PackItem>) {
    save({ ...list, items: list.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)) })
  }

  function removeItem(item: PackItem) {
    save({
      ...list,
      items: list.items.filter((it) => it.id !== item.id),
      dismissed:
        item.catalogId && !list.dismissed.includes(item.catalogId) ? [...list.dismissed, item.catalogId] : list.dismissed,
    })
  }

  const phase = list.phase
  const packedKey = phase === 'out' ? 'packedOut' : 'packedBack'
  const done = list.items.filter((it) => it[packedKey]).length
  const total = list.items.length
  const leftBehind = list.items.filter((it) => it.packedOut && !it.packedBack).length
  const wx = weatherRange(currentTrip)
  const days = tripDays(currentTrip)
  const flies = tripFlies(currentTrip)

  return (
    <div className="space-y-5" data-guide="pack-list">
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="display text-4xl">{phase === 'out' ? t('pack.outTitle') : t('pack.backTitle')}</h1>
          <div className="display pack-count">{done}<span>/{total}</span></div>
        </div>
        <div className="k-bar k-bar-sm mt-2.5" role="progressbar" aria-label={t('pack.progress')} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
          {done > 0 && <i style={{ width: `${(done / total) * 100}%` }} />}
        </div>
        {phase === 'out' && total > 0 && done === total && <p className="mt-2 text-sm font-bold" style={{ color: 'var(--good)' }}>{t('pack.ready')}</p>}
        {phase === 'back' && leftBehind > 0 && <p className="mt-2 text-sm font-bold" style={{ color: 'var(--warn)' }}>{t('pack.leftBehind', { n: leftBehind })}</p>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="k-seg" role="group" aria-label={t('pack.groupBy')}>
          <TripButton type="button" aria-pressed={list.groupBy === 'category'} onClick={() => save({ ...list, groupBy: 'category' })}>{t('pack.byCat')}</TripButton>
          <TripButton type="button" aria-pressed={list.groupBy === 'bag'} onClick={() => save({ ...list, groupBy: 'bag' })}>{t('pack.byBag')}</TripButton>
        </div>
        {phase === 'out' ? (
          <TripButton className="btn btn-accent" onClick={() => save(applyReturnExtras({ ...list, phase: 'back' }))}>{t('pack.startReturn')}</TripButton>
        ) : (
          <TripButton className="btn" onClick={() => save({ ...list, phase: 'out' })}>{t('pack.backToOut')}</TripButton>
        )}
      </div>

      <div className="paper flex items-center justify-between gap-3 px-4">
        <span className="k-sub">{wx.known ? t('pack.weatherLine', { n: days, min: wx.tMin, max: wx.tMax }) : t('pack.weatherPending', { n: days })}</span>
        <TripButton className="link-btn" onClick={() => save(applyPackingSuggestions(currentTrip, list))}>{t('pack.refreshSuggestions')}</TripButton>
      </div>

      <div className="paper overflow-hidden" data-guide="pack-tips">
        <TripButton
          type="button"
          className="flex w-full items-center justify-between px-4 py-3 text-left"
          onClick={() => setTipsOpen((v) => !v)}
        >
          <span className="text-sm font-medium">
            {flies ? t('pack.tips') : t('pack.tipsMaybe')}
          </span>
          <span className="text-xs" style={{ color: 'var(--muted)' }}>
            {tipsOpen ? t('pack.tipsHide') : t('pack.tipsShow')}
          </span>
        </TripButton>
        {tipsOpen && (
          <div className="grid gap-3 border-t px-4 py-4 sm:grid-cols-2" style={{ borderColor: 'var(--line)' }}>
            {FLIGHT_TIPS.map((tip) => (
              <article key={tip} className="rounded-2xl p-3" style={{ background: 'color-mix(in srgb, var(--ink) 5%, transparent)' }}>
                <div className="text-sm font-medium">{t(`pack.tip.${tip}t`)}</div>
                <p className="mt-1 text-xs leading-5" style={{ color: 'var(--muted)' }}>
                  {t(`pack.tip.${tip}s`)}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>

      {grouped.map((g) => (
        <section key={g.key} className="paper">
          <h2 className="border-b px-4 py-2.5 text-sm" style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}>
            {list.groupBy === 'category' ? t(`pack.cat.${g.key}`) : t(`pack.bag.${g.key}`)}
          </h2>
          <ul>
            {g.items.map((item) => {
              const checked = item[packedKey]
              const warnBack = phase === 'back' && item.packedOut && !item.packedBack
              const name = itemName(item, t)
              return (
                <li key={item.id} className="pack-row">
                  <label className="pack-check">
                    <TripInput type="checkbox" checked={checked} onChange={(e) => patchItem(item.id, { [packedKey]: e.target.checked })} />
                    <span className="min-w-0">
                      <span className="pack-name">{name}</span>
                      {item.qty > 1 && <b className="pack-qty"> ×{item.qty}</b>}
                      {item.suggested && <small style={{ color: 'var(--muted)' }}> {t('pack.suggested')}</small>}
                      {warnBack && <small className="block" style={{ color: 'var(--warn)' }}>{t('pack.bringBack')}</small>}
                    </span>
                  </label>
                  {list.groupBy === 'category' && (
                    <TripSelect className="pack-bag" value={item.bag} onChange={(e) => patchItem(item.id, { bag: e.target.value as PackBag })} aria-label={`${name} · ${t('pack.bag')}`}>
                      {PACK_BAGS.map((b) => (
                        <option key={b} value={b}>{t(`pack.bag.${b}`)}</option>
                      ))}
                    </TripSelect>
                  )}
                  {!readOnly && (
                    <PopMenu
                      label="···"
                      triggerClassName="pack-more"
                      ariaLabel={`${name} · ${t('pack.more')}`}
                      stepper={{ label: t('pack.qty'), value: item.qty, min: 1, onChange: (qty) => patchItem(item.id, { qty }) }}
                      items={[{ key: 'delete', label: t('pack.delete'), danger: true, onSelect: () => removeItem(item) }]}
                    />
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      <form
        className="paper space-y-3 p-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (!draft.trim()) return
          save({ ...list, items: [...list.items, customPackItem(draft, cat, bag)] })
          setDraft('')
        }}
      >
        <div className="flex items-center gap-2 text-sm">
          <Luggage size={16} /> {t('pack.add')}
        </div>
        <TripInput className="field" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('pack.addPh')} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>{t('pack.category')}</Label>
            <TripSelect className="field" value={cat} onChange={(e) => setCat(e.target.value as PackCategory)}>
              {PACK_CATS.map((c) => (
                <option key={c} value={c}>
                  {t(`pack.cat.${c}`)}
                </option>
              ))}
            </TripSelect>
          </div>
          <div>
            <Label>{t('pack.bag')}</Label>
            <TripSelect className="field" value={bag} onChange={(e) => setBag(e.target.value as PackBag)}>
              {PACK_BAGS.map((b) => (
                <option key={b} value={b}>
                  {t(`pack.bag.${b}`)}
                </option>
              ))}
            </TripSelect>
          </div>
        </div>
        <TripButton className="btn" type="submit" disabled={!draft.trim()}>
          <Plus size={15} /> {t('pack.addBtn')}
        </TripButton>
      </form>
    </div>
  )
}

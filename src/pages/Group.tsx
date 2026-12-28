import { useShared } from '../collaborationState'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useApp, useTrip } from '../store'
import { MEMBER_COLORS } from '../catalog'
import type { Role } from '../types'
import { uid } from '../lib'
import { useT } from '../i18n'
import { hotelCity } from '../hotelCity'

export default function Group() {
  const { id } = useParams()
  const trip = useTrip(id)
  const updateTrip = useApp((s) => s.updateTrip)
  const toggleVote = useApp((s) => s.toggleVote)
  const { t } = useT()
  const [name, setName] = useState('')
  const session = useShared((state) => id ? state.sessions[id] : undefined)
  const owner = !session || session.role === 'owner'
  if (!trip) return null

  const nextCount = Math.max(trip.travellers, trip.members.length + 1)
  const hotelVote = trip.saved.filter((s) => s.kind === 'hotel' && (s.status === 'comparing' || s.status === 'shortlisted' || s.status === 'chosen' || s.status === 'booked'))
  // Each city is its own choice, so the votes are grouped by city in trip order.
  const cityOrder = Array.from(new Set(trip.days.map((day) => day.city)))
  const hotelGroups = Array.from(new Set(hotelVote.map((h) => hotelCity(h, trip))))
    .sort((a, b) => (a ? cityOrder.indexOf(a) : 999) - (b ? cityOrder.indexOf(b) : 999))
    .map((city) => {
      const dayNumbers = trip.days.flatMap((day, index) => day.city === city ? [index + 1] : [])
      const from = dayNumbers[0], to = dayNumbers[dayNumbers.length - 1]
      return { city, days: !city || !from ? '' : from === to ? t('k.route.day', { n: from }) : t('k.route.days', { from, to }), items: hotelVote.filter((h) => hotelCity(h, trip) === city) }
    })

  return (
    <div className="space-y-6">
      <h1 className="display text-4xl">{t('group.title')}</h1>
      {!owner && <p className="text-sm">{t('collab.ownerOnly')}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {trip.members.map((m) => (
          <div key={m.id} className="paper flex flex-wrap items-center gap-3 p-4">
            <span className="grid h-10 w-10 place-items-center rounded-full text-white" style={{ background: m.color }}>
              {m.name.slice(0, 1)}
            </span>
            <div className="min-w-[10rem] flex-1">
              <input
                className="field w-full min-w-0"
                disabled={!owner}
                aria-label={t('group.namePh', { n: trip.members.indexOf(m) + 1 })}
                placeholder={t('group.namePh', { n: trip.members.indexOf(m) + 1 })}
                value={m.name}
                onChange={(e) =>
                  updateTrip(trip.id, {
                    members: trip.members.map((x) => (x.id === m.id ? { ...x, name: e.target.value } : x)),
                  })
                }
              />
            </div>
            <select
              className="field w-auto"
              disabled={!owner || !!session && m.role === 'owner'}
              value={m.role}
              onChange={(e) =>
                updateTrip(trip.id, {
                  members: trip.members.map((x) => (x.id === m.id ? { ...x, role: e.target.value as Role } : x)),
                })
              }
            >
              <option disabled={!!session} value="owner">{t('role.owner')}</option>
              <option value="editor">{t('role.editor')}</option>
              <option value="viewer">{t('role.viewer')}</option>
            </select>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <input className="field" placeholder={t('group.invite')} value={name} onChange={(e) => setName(e.target.value)} />
        <button
          className="btn"
          disabled={!owner || !name.trim() || trip.members.length >= 100 || nextCount > 100 || nextCount * trip.budgetPerPerson > 1_000_000_000_000}
          onClick={() => {
            updateTrip(trip.id, {
              members: [
                ...trip.members,
                { id: uid(), name: name.trim(), role: 'editor', color: MEMBER_COLORS[trip.members.length % MEMBER_COLORS.length] },
              ],
              travellers: nextCount,
              totalBudget: nextCount * trip.budgetPerPerson,
            })
            setName('')
          }}
        >
          {t('group.add')}
        </button>
      </div>

      <section className="paper p-5">
        <h2 className="display text-2xl">{t('group.hotel')}</h2>
        <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
          {t(hotelGroups.length ? 'group.hotelHint' : 'group.hotelEmpty')}
        </p>
        {hotelGroups.map((group, groupIndex) => <div key={group.city || 'other'} className={groupIndex ? 'mt-5' : 'mt-4'}>
        <h3 className="text-xs font-black" style={{ color: 'var(--muted)' }}>{group.city || t('group.otherCity')}{group.days && ` · ${group.days}`}</h3>
        <div className="mt-2 space-y-3">
          {group.items.map((h) => {
            const votes = Object.values(h.votes).filter(Boolean).length
            return (
              <div key={h.id}>
                <div className="flex justify-between text-sm">
                  <span>{h.name}</span>
                  <span>{t('group.votes', { n: votes })}</span>
                </div>
                <div className="mt-1 flex gap-1">
                  {trip.members.map((m) => (
                    <button
                      key={m.id}
                      disabled={!!session && session.memberId !== m.id}
                      className="vote-pill"
                      style={{ background: h.votes[m.id] ? m.color : 'var(--bg-2)', color: h.votes[m.id] ? 'white' : 'inherit' }}
                      onClick={() => toggleVote(trip.id, h.id, m.id)}
                    >
                      {m.name}
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
        </div>)}
      </section>
    </div>
  )
}

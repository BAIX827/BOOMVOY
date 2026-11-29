import { useId, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { useT } from './i18n'

/**
 * 你的想法 as a loose questionnaire (老大 11-29: semi-structured, nothing required). Each question takes a tap on
 * a chip, a few typed words, or both; whatever is filled in goes into the prompt as "- label: answer" lines.
 */
export type Brief = {
  where: string
  when: string
  days: string
  daysText: string
  who: string
  people: string
  pace: string
  likes: string[]
  likesText: string
  budget: string
  budgetText: string
  from: string
  note: string
}

export const emptyBrief = (from = ''): Brief => ({ where: '', when: '', days: '', daysText: '', who: '', people: '', pace: '', likes: [], likesText: '', budget: '', budgetText: '', from, note: '' })

const DAYS = ['3', '5', '7', '10', '14']
const WHO = ['solo', 'couple', 'friends', 'kids', 'parents']
const PACE = ['slow', 'easy', 'packed']
const LIKES = ['food', 'temples', 'nature', 'museums', 'shopping', 'photos', 'night', 'offbeat']
const BUDGET = ['low', 'mid', 'high']

type T = (key: string, vars?: Record<string, string | number>) => string

/** The filled-in answers as prompt lines, in the App's language. Empty when nothing is filled in. */
export function briefText(b: Brief, t: T) {
  const join = (parts: string[]) => parts.map((p) => p.trim()).filter(Boolean).join(t('k.brief.sep'))
  const days = b.daysText.trim() || (b.days ? t('k.brief.nDays', { n: b.days }) : '')
  const who = join([b.who ? t(`k.brief.who.${b.who}`) : '', b.people.trim() ? t('k.brief.nPeople', { n: b.people.trim() }) : ''])
  const rows: [string, string][] = [
    ['where', b.where], ['when', b.when], ['days', days], ['who', who],
    ['pace', b.pace ? t(`k.brief.pace.${b.pace}`) : ''],
    ['likes', join([...b.likes.map((k) => t(`k.brief.likes.${k}`)), b.likesText])],
    ['budget', join([b.budget ? t(`k.brief.budget.${b.budget}`) : '', b.budgetText])],
    ['from', b.from], ['note', b.note],
  ]
  return rows.filter(([, v]) => v.trim()).map(([k, v]) => `- ${t(`k.brief.q.${k}`)}${t('k.brief.colon')}${v.trim().replace(/\s*\n\s*/g, ' ')}`).join('\n')
}

function Chips({ options, value, onPick, label, multi, children }: { options: string[]; value: string | string[]; onPick: (v: string) => void; label: (v: string) => string; multi?: boolean; children?: ReactNode }) {
  return <div className="k-brief-chips" role="group">
    {options.map((o) => {
      const on = multi ? (value as string[]).includes(o) : value === o
      return <button key={o} type="button" className={`k-pick${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onPick(o)}>{label(o)}</button>
    })}
    {children}
  </div>
}

export function TripBrief({ value, onChange }: { value: Brief; onChange: (b: Brief) => void }) {
  const { t } = useT()
  const id = useId()
  const [more, setMore] = useState(false)
  const set = (patch: Partial<Brief>) => onChange({ ...value, ...patch })
  const toggle = (key: 'who' | 'pace' | 'budget') => (v: string) => set({ [key]: value[key] === v ? '' : v })
  const filled = briefText(value, t).split('\n').filter(Boolean).length
  const hidden = filled - (value.where.trim() ? 1 : 0)
  const q = (key: string) => <span className="k-brief-q">{t(`k.brief.q.${key}`)}</span>

  return <fieldset className="k-brief">
    <legend className="k-brief-head"><b>{t('k.brief.title')}</b><small>{filled ? t('k.brief.filled', { n: filled }) : t('k.brief.optional')}</small></legend>

    <label className="k-brief-row">{q('where')}<input className="field" maxLength={120} value={value.where} placeholder={t('k.brief.ph.where')} onChange={(e) => set({ where: e.target.value })} /></label>
    <button type="button" className="k-brief-more" aria-expanded={more} aria-controls={`${id}-more`} onClick={() => setMore((v) => !v)}>
      <span>{more ? t('k.brief.less') : t('k.brief.more')}</span>
      {!more && hidden > 0 && <em>{t('k.brief.hiddenFilled', { n: hidden })}</em>}
      <ChevronDown size={16} aria-hidden="true" />
    </button>

    {more && <div id={`${id}-more`} className="k-brief-rest">
    <label className="k-brief-row">{q('when')}<input className="field" maxLength={80} value={value.when} placeholder={t('k.brief.ph.when')} onChange={(e) => set({ when: e.target.value })} /></label>

    <div className="k-brief-row" role="group" aria-labelledby={`${id}-days`}>
      <span id={`${id}-days`} className="k-brief-q">{t('k.brief.q.days')}</span>
      <Chips options={DAYS} value={value.days} onPick={(v) => set({ days: value.days === v ? '' : v, daysText: '' })} label={(v) => t('k.brief.nDays', { n: v })}><input className="field k-brief-small" aria-label={t('k.brief.q.days')} maxLength={40} value={value.daysText} placeholder={t('k.brief.ph.days')} onChange={(e) => set({ daysText: e.target.value, days: '' })} /></Chips>
    </div>

    <div className="k-brief-row" role="group" aria-labelledby={`${id}-who`}>
      <span id={`${id}-who`} className="k-brief-q">{t('k.brief.q.who')}</span>
      <Chips options={WHO} value={value.who} onPick={toggle('who')} label={(v) => t(`k.brief.who.${v}`)}><input className="field k-brief-small" aria-label={t('k.brief.peopleLabel')} inputMode="numeric" maxLength={20} value={value.people} placeholder={t('k.brief.ph.people')} onChange={(e) => set({ people: e.target.value })} /></Chips>
    </div>

    <div className="k-brief-row" role="group" aria-labelledby={`${id}-pace`}>
      <span id={`${id}-pace`} className="k-brief-q">{t('k.brief.q.pace')}</span>
      <Chips options={PACE} value={value.pace} onPick={toggle('pace')} label={(v) => t(`k.brief.pace.${v}`)} />
    </div>

    <div className="k-brief-row" role="group" aria-labelledby={`${id}-likes`}>
      <span id={`${id}-likes`} className="k-brief-q">{t('k.brief.q.likes')} <small>{t('k.brief.multi')}</small></span>
      <Chips multi options={LIKES} value={value.likes} onPick={(v) => set({ likes: value.likes.includes(v) ? value.likes.filter((x) => x !== v) : [...value.likes, v] })} label={(v) => t(`k.brief.likes.${v}`)} />
      <input className="field" aria-label={t('k.brief.q.likes')} maxLength={200} value={value.likesText} placeholder={t('k.brief.ph.likes')} onChange={(e) => set({ likesText: e.target.value })} />
    </div>

    <div className="k-brief-row" role="group" aria-labelledby={`${id}-budget`}>
      <span id={`${id}-budget`} className="k-brief-q">{t('k.brief.q.budget')}</span>
      <Chips options={BUDGET} value={value.budget} onPick={toggle('budget')} label={(v) => t(`k.brief.budget.${v}`)}><input className="field k-brief-small" aria-label={t('k.brief.q.budget')} maxLength={60} value={value.budgetText} placeholder={t('k.brief.ph.budget')} onChange={(e) => set({ budgetText: e.target.value })} /></Chips>
    </div>

    <label className="k-brief-row">{q('from')}<input className="field" maxLength={120} value={value.from} placeholder={t('k.brief.ph.from')} onChange={(e) => set({ from: e.target.value })} /></label>
    <label className="k-brief-row">{q('note')}<textarea className="field" rows={2} maxLength={500} value={value.note} placeholder={t('k.brief.ph.note')} onChange={(e) => set({ note: e.target.value })} /></label>
    </div>}
  </fieldset>
}

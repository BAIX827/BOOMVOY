import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Modal } from './ui'
import { formatRange, toISODate } from './lib'
import type { Trip } from './types'
import { validTripDate, shiftDate } from './tripSchedule'
import { useApp } from './store'
import DestinationArt from './DestinationArt'
import { THEMES } from './catalog'
import { themeLabel, useT } from './i18n'

/** Ready-made trips to copy as a starting point; lives in Create trip so starting a trip has one entry. */
export default function TemplatePicker() {
  const templates = useApp((s) => s.trips).filter((tr) => tr.template)
  const cloneTrip = useApp((s) => s.cloneTrip)
  const nav = useNavigate()
  const { t, locale } = useT()
  const [copying, setCopying] = useState<Trip | null>(null)
  const [start, setStart] = useState(toISODate(new Date()))
  return <>
    <div className="grid gap-6 lg:grid-cols-2" data-guide="template-list">
      {templates.map((tr) => (
        <article key={tr.id} className="scrap">
          <div className="paper p-5"><DestinationArt city={tr.destinations[0]} theme={tr.theme} sizes="(max-width: 1023px) calc(100vw - 72px), 560px" /><h2 className="display mt-3 text-2xl">{tr.name}</h2></div>
          <div className="px-2 pt-4">
            <div className="text-sm" style={{ color: 'var(--muted)' }}>{formatRange(tr.startDate, tr.endDate, locale)} · {tr.origin} → {tr.destinations.join(' → ')}</div>
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="chip">{themeLabel(t, tr.theme)} {THEMES[tr.theme].name}</span>
              <span className="chip">{t('explore.days', { n: tr.days.length })}</span>
            </div>
            <div className="mt-5 flex gap-2">
              <button className="btn" onClick={() => setCopying(tr)}>{t('explore.copy')}</button>
              <button className="btn btn-ghost" onClick={() => nav(`/share/${tr.id}`)}>{t('explore.peek')}</button>
            </div>
          </div>
        </article>
      ))}
    </div>
    {copying && <Modal open title={t('explore.copyTitle')} onClose={() => setCopying(null)}><div className="space-y-4"><label className="block">{t('explore.start')}<input className="field mt-2" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>{validTripDate(start) && <p>{start} → {shiftDate(start, copying.days.length - 1)} · {copying.days.length} {t('settings.days')}</p>}<button className="btn" disabled={!validTripDate(start)} onClick={() => { const id = cloneTrip(copying.id, true, start); nav(`/trip/${id}`) }}>{t('explore.copy')}</button></div></Modal>}
  </>
}

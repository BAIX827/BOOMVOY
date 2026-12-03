import { useEffect, useRef, useState } from 'react'
import { replaceTravelData, useApp } from './store'
import { resolveBackend } from './llm'
import { useT } from './i18n'
import { acceptDownloadedSnapshot, createSyncSnapshot, downloadSnapshot, restoreLocalPhotos, uploadSnapshot, type SyncConflict } from './syncClient'

/** Self-hosted backend sync. Hidden in the iOS App since 12-03 (老大选方案乙); comes back when cloud sync exists. */
export function BackendSyncCard() {
  const profile = useApp((s) => s.profile)
  const trips = useApp((s) => s.trips)
  const setProfile = useApp((s) => s.setProfile)
  const backend = resolveBackend(profile)
  const { t } = useT()
  const [syncToken, setSyncToken] = useState('')
  const [syncBusy, setSyncBusy] = useState(false)
  const [syncStatus, setSyncStatus] = useState('')
  const [syncConflict, setSyncConflict] = useState<SyncConflict | null>(null)
  const syncRequest = useRef<AbortController | null>(null)

  useEffect(() => () => syncRequest.current?.abort(), [])

  function beginSync() {
    syncRequest.current?.abort()
    const controller = new AbortController()
    syncRequest.current = controller
    return controller
  }

  function changeSyncScope() {
    syncRequest.current?.abort()
    syncRequest.current = null
    setSyncBusy(false)
    setSyncConflict(null)
    setSyncStatus('')
  }

  async function upload() {
    if (!backend.ready || !syncToken.trim() || syncBusy) { setSyncStatus(t('sync.needConfig')); return }
    const controller = beginSync()
    setSyncBusy(true); setSyncStatus('')
    try {
      const result = await uploadSnapshot(backend, syncToken, createSyncSnapshot(profile, trips), controller.signal)
      if (controller.signal.aborted) return
      setSyncConflict(result.ok ? null : result)
      setSyncStatus(result.ok ? t('sync.uploaded', { n: result.revision }) : t('sync.conflict', { n: result.revision }))
    } catch {
      if (controller.signal.aborted) return
      setSyncStatus(t('sync.failed'))
    } finally {
      if (syncRequest.current === controller) syncRequest.current = null
      if (!controller.signal.aborted) setSyncBusy(false)
    }
  }

  async function download() {
    if (!backend.ready || !syncToken.trim() || syncBusy) { setSyncStatus(t('sync.needConfig')); return }
    const controller = beginSync()
    setSyncBusy(true); setSyncStatus('')
    try {
      const result = syncConflict ? { ok: true as const, revision: syncConflict.revision, etag: syncConflict.etag, updatedAt: null, snapshot: syncConflict.snapshot }
        : await downloadSnapshot(backend, syncToken, controller.signal)
      if (controller.signal.aborted) return
      if (!result.snapshot) {
        acceptDownloadedSnapshot(backend, result.revision, result.etag)
        setSyncConflict(null)
        setSyncStatus(t('sync.empty'))
        return
      }
      if (!window.confirm(t('sync.downloadConfirm'))) return
      const current = useApp.getState()
      const templates = current.trips.filter((trip) => trip.template)
      replaceTravelData({
        trips: [...restoreLocalPhotos(result.snapshot.trips, current.trips), ...templates],
        profile: { ...current.profile, ...result.snapshot.profile, backendUrl: current.profile.backendUrl },
      })
      acceptDownloadedSnapshot(backend, result.revision, result.etag)
      setSyncConflict(null)
      setSyncStatus(t('sync.downloaded', { n: result.revision }))
    } catch {
      if (controller.signal.aborted) return
      setSyncStatus(t('sync.failed'))
    } finally {
      if (syncRequest.current === controller) syncRequest.current = null
      if (!controller.signal.aborted) setSyncBusy(false)
    }
  }

  return (
      <div className="paper mt-6 space-y-3 p-6">
        <h2 className="display text-2xl">{t('sync.title')}</h2>
        <details>
          <summary className="cursor-pointer text-sm">{t('profile.apiUrl')}</summary>
          <input className="field mt-2" aria-label={t('profile.apiUrl')} placeholder="/api" value={profile.backendUrl || ''}
            onChange={(e) => { changeSyncScope(); setProfile({ backendUrl: e.target.value }) }} />
        </details>
        <p className="text-sm" style={{ color: 'var(--muted)' }}>{t('sync.hint')}</p>
        <label className="block space-y-2 text-sm">
          <span>{t('sync.token')}</span>
          <input className="field" type="password" autoComplete="off" value={syncToken} onChange={(event) => { changeSyncScope(); setSyncToken(event.target.value) }} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button className="btn" disabled={syncBusy} onClick={() => void upload()}>{t('sync.upload')}</button>
          <button className="btn btn-ghost" disabled={syncBusy} onClick={() => void download()}>{t('sync.download')}</button>
        </div>
        {syncStatus && <p role="status" className="text-sm">{syncStatus}</p>}
      </div>
  )
}

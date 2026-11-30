import { useEffect, useState } from 'react'
import { appleSignInAvailable, cloudSignedIn, cloudStatus, onCloudChange, signInWithApple, signOutCloud, type CloudStatus } from './cloudAi'
import { useT } from './i18n'

/** 我 → 账号和 AI 额度: Apple sign-in and the free AI credit. Nothing else in the App needs it. */
export function AccountCard() {
  const { t } = useT()
  const [signedIn, setSignedIn] = useState(cloudSignedIn)
  const [status, setStatus] = useState<CloudStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    let live = true
    const refresh = () => {
      setSignedIn(cloudSignedIn())
      if (!cloudSignedIn()) { setStatus(null); return }
      cloudStatus().then((s) => { if (live) { setStatus(s); setNote('') } }, () => { if (live) setNote('k.acct.offline') })
    }
    refresh()
    const off = onCloudChange(refresh)
    return () => { live = false; off() }
  }, [t])

  async function signIn() {
    setBusy(true)
    setNote('')
    try {
      setStatus(await signInWithApple())
    } catch (error) {
      const msg = error instanceof Error ? error.message : ''
      // Closing the Apple sheet is not a failure; error 1000 means no Apple ID is signed in on this device.
      if (msg === 'apple-unavailable') setNote('k.acct.appOnly')
      else if (msg === 'apple-1000') setNote('k.acct.noAppleId')
      else if (!/cancel/i.test(msg)) setNote('k.acct.failed')
    } finally {
      setBusy(false)
    }
  }

  const member = status?.plan === 'member'
  const allowance = status?.allowance || 0
  const left = status?.remaining ?? 0
  const pct = allowance > 0 ? Math.min(100, Math.max(0, (left / allowance) * 100)) : 0
  return (
    <section className="k-card k-acct" aria-labelledby="k-acct-title">
      <h2 id="k-acct-title" className="k-acct-title">{t('k.acct.title')}</h2>
      {!signedIn ? <>
        <p className="k-acct-text">{t('k.acct.pitch')}</p>
        {appleSignInAvailable()
          ? <button type="button" className="k-apple" onClick={signIn} disabled={busy}><span className="k-apple-logo" aria-hidden="true"></span>{busy ? t('k.acct.signingIn') : t('k.acct.signIn')}</button>
          : <p className="k-acct-note">{t('k.acct.appOnly')}</p>}
      </> : <>
        {member ? <p className="k-acct-text">{t('k.acct.member')}</p> : status && status.reason !== 'signed-out' ? <>
          <div className="k-acct-row"><span>{t('k.acct.left')}</span><b>{Math.round(pct)}%</b></div>
          <div className="k-bar k-bar-sm" role="progressbar" aria-label={t('k.acct.left')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}><i style={{ width: `${pct}%` }} /></div>
        </> : <p className="k-acct-text">{t('k.acct.loading')}</p>}
        {status && !status.ok && status.message ? <p className="k-acct-note">{status.message}</p> : null}
        <p className="k-acct-text">{t('k.acct.free')}</p>
        <button type="button" className="btn btn-ghost" onClick={signOutCloud}>{t('k.acct.signOut')}</button>
      </>}
      {note ? <p className="k-acct-note" role="status">{t(note)}</p> : null}
    </section>
  )
}

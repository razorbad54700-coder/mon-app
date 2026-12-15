// Bandeau « nouvelle version ». Sur l'appli Windows (portable) la mise à jour se télécharge toute seule en arrière-plan,
// puis s'installe au clic sur « Redémarrer » ou, au plus tard, quand on ferme l'appli. Ailleurs : simple lien de téléchargement.
import { useEffect, useRef, useState } from 'react'
import * as api from '../lib/api'

type Desk = {
  canUpdate?: () => Promise<boolean>
  downloadUpdate?: (url: string, sha256?: string) => Promise<{ ok: boolean; ready?: boolean; error?: string }>
  applyUpdate?: () => Promise<boolean>
  onUpdateProgress?: (cb: (n: number) => void) => () => void
}
const desk = () => (window as unknown as { monappDesktop?: Desk }).monappDesktop

export default function UpdateBar({ upd, top }: { upd: api.UpdateInfo | null; top: number }) {
  const [hidden, setHidden] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'down' | 'ready' | 'fail'>('idle')
  const [pct, setPct] = useState(0)
  const started = useRef('')
  const isApk = typeof (window as unknown as { Capacitor?: unknown }).Capacitor !== 'undefined'
  const newer = !api.isHosted && upd?.enabled && upd.version && api.isNewer(upd.version, api.APP_VERSION) ? upd.version : null
  const exe = upd?.assets?.find((x) => x.name.toLowerCase().endsWith('.exe'))

  useEffect(() => {
    const d = desk()
    if (!newer || !exe || !d?.canUpdate || !d.downloadUpdate || started.current === newer) return
    started.current = newer
    let off: (() => void) | undefined
    void d.canUpdate().then(async (can) => {
      if (!can) return
      setPhase('down')
      off = d.onUpdateProgress?.((n) => setPct(n))
      const r = await d.downloadUpdate!(exe.url, exe.sha256)
      setPhase(r.ok ? 'ready' : 'fail')
    })
    return () => off?.()
  }, [newer, exe])

  if (!newer || hidden) return null
  const asset = isApk ? upd?.assets?.find((x) => x.name.toLowerCase().endsWith('.apk')) : exe
  const link = <a href={asset?.url ?? upd?.page} target="_blank" rel="noreferrer">Télécharger</a>
  return (
    <div className="toast" style={{ background: '#5865f233', color: '#c9cdfb', top }}>
      {phase === 'down' && <>Mise à jour {newer} en cours de téléchargement… {pct} %</>}
      {phase === 'ready' && (
        <>
          La mise à jour {newer} est prête.{' '}
          <button className="small" onClick={() => void desk()?.applyUpdate?.()}>Redémarrer maintenant</button>{' '}
          <button className="small ghost" onClick={() => setHidden(true)}>Plus tard</button>{' '}
          <span style={{ opacity: 0.75 }}>(sinon elle s'installe quand tu fermes MonApp)</span>
        </>
      )}
      {(phase === 'idle' || phase === 'fail') && (
        <>
          Nouvelle version {newer} disponible (tu as la {api.APP_VERSION}). {link}{' '}
          <button className="small ghost" onClick={() => setHidden(true)}>Plus tard</button>
        </>
      )}
    </div>
  )
}

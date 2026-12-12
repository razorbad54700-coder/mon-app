import { useEffect, useRef, useState } from 'react'
import { getPrefs, usePrefs } from '../lib/prefs'
import { rmsDb } from '../lib/noiseGate'

// Test du micro : barre de niveau en direct + trait du seuil de la porte de bruit.
// Parle normalement : la barre doit dépasser le trait ; tais-toi : elle doit rester en dessous.
export default function MicTest() {
  const prefs = usePrefs()
  const [on, setOn] = useState(false)
  const [err, setErr] = useState('')
  const [level, setLevel] = useState(-100)
  const stopRef = useRef<() => void>(() => undefined)
  useEffect(() => () => stopRef.current(), [])

  async function start() {
    setErr('')
    try {
      const pr = getPrefs()
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: pr.echoCancellation, noiseSuppression: pr.noiseSuppression, autoGainControl: pr.autoGainControl, ...(pr.micId ? { deviceId: { ideal: pr.micId } } : {}) },
      })
      const ctx = new AudioContext()
      const an = ctx.createAnalyser()
      an.fftSize = 1024
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = 90
      ctx.createMediaStreamSource(stream).connect(hp)
      hp.connect(an)
      const buf = new Float32Array(an.fftSize)
      const iv = setInterval(() => { an.getFloatTimeDomainData(buf); setLevel(rmsDb(buf)) }, 50)
      stopRef.current = () => { clearInterval(iv); stream.getTracks().forEach((t) => t.stop()); void ctx.close().catch(() => undefined); stopRef.current = () => undefined }
      setOn(true)
    } catch {
      setErr('Micro refusé ou introuvable.')
    }
  }
  const stop = () => { stopRef.current(); setOn(false); setLevel(-100) }
  const pos = (db: number) => Math.max(0, Math.min(100, ((db + 80) / 80) * 100)) // -80 dB … 0 dB
  const open = level > (prefs.gateAuto ? -45 : prefs.gateThreshold) // en mode auto, le seuil réel suit le bruit de fond : repère indicatif
  return (
    <div className="mictest">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="muted">{on ? (open ? 'Ta voix passe' : 'Silence (coupé)') : (prefs.gateAuto ? 'Teste ton micro (le réglage est automatique).' : 'Teste ton micro pour régler le seuil.')}</span>
        <button className="small ghost" onClick={() => (on ? stop() : void start())}>{on ? 'Arrêter le test' : 'Tester le micro'}</button>
      </div>
      <div className="mt-bar"><div className={'mt-fill' + (open ? ' open' : '')} style={{ width: pos(level) + '%' }} />{!prefs.gateAuto && <div className="mt-thr" style={{ left: pos(prefs.gateThreshold) + '%' }} />}</div>
      {err && <div className="error">{err}</div>}
    </div>
  )
}

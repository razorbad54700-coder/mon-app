import { useEffect, useMemo } from 'react'
import { getPrefs } from '../lib/prefs'

// Fanfare synthétisée (aucun fichier son nécessaire)
function fanfare() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new AC()
    const notes = [392, 523.25, 659.25, 783.99, 1046.5]
    notes.forEach((f, i) => {
      const t = ctx.currentTime + i * 0.13
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'sawtooth'
      o.frequency.value = f
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.03)
      g.gain.exponentialRampToValueAtTime(0.0001, t + (i === notes.length - 1 ? 1.4 : 0.35))
      o.connect(g).connect(ctx.destination)
      o.start(t)
      o.stop(t + 1.5)
    })
    setTimeout(() => void ctx.close(), 2500)
  } catch { /* pas de son, tant pis */ }
}

export default function FounderArrival({ server, who, welcome, onDone }: { server: string; who: string; welcome?: boolean; onDone: () => void }) {
  const sparks = useMemo(
    () => Array.from({ length: 40 }, (_, i) => ({ id: i, x: Math.random() * 100, d: 1.8 + Math.random() * 2.2, delay: Math.random() * 1.5, s: 6 + Math.random() * 10 })),
    [],
  )
  useEffect(() => {
    let on = true
    try { on = getPrefs().messageSound !== false } catch { /* ignoré */ }
    if (on) fanfare()
    const t = setTimeout(onDone, 5200)
    return () => clearTimeout(t)
  }, [onDone])
  const text = 'LE FONDATEUR ARRIVE'
  return (
    <div className="founder-arrival" onClick={onDone} role="alert">
      <div className="fa-rays" />
      <div className="fa-ring r1" /><div className="fa-ring r2" /><div className="fa-ring r3" />
      {sparks.map((p) => (
        <span key={p.id} className="fa-spark" style={{ left: p.x + '%', width: p.s, height: p.s, animationDuration: p.d + 's', animationDelay: p.delay + 's' }} />
      ))}
      <div className="fa-center">
        <div className="fa-crown">👑</div>
        <div className="fa-title">
          {[...(welcome ? 'BIENVENUE, FONDATEUR' : text)].map((c, i) => (
            <span key={i} style={{ animationDelay: 0.5 + i * 0.045 + 's' }}>{c === ' ' ? ' ' : c}</span>
          ))}
        </div>
        <div className="fa-name">{who}</div>
        {server && <div className="fa-sub">vient d’entrer dans « {server} »</div>}
      </div>
    </div>
  )
}

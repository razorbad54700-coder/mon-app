import { useEffect, useMemo, useRef, useState } from 'react'
import * as api from '../../lib/api'
import { colorOf, nameOf, type GameProps } from '../../lib/arcade'
import { SOLO_BY_ID } from './solo'

// Jeu d'arcade en défi : tout le monde joue la même partie (même graine) et compare ses scores.
export default function SoloPlay(p: GameProps) {
  const st = p.s.st as { id: string; seed: number; diff: 'facile' | 'normal' | 'difficile'; results: Record<string, { score: number; detail: string; tries: number }>; live: Record<string, number>; lower: boolean }
  const game = SOLO_BY_ID[st.id]
  const canvas = useRef<HTMLCanvasElement>(null)
  const [run, setRun] = useState(0)
  const [final, setFinal] = useState<{ score: number; detail?: string } | null>(null)
  const [live, setLive] = useState<Record<string, number>>({})
  const [best, setBest] = useState<{ name: string; score: number }[] | null>(null)
  const sid = p.s.id
  const inGame = p.s.players.some((x) => x.id === p.me && !x.left)
  const act = p.act

  useEffect(() => p.fx((d) => { if (d.kind === 'live' && d.sid === sid) setLive((l) => ({ ...l, [d.u]: d.score })) }), [sid]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = canvas.current
    if (!el || !game || !inGame) return
    setFinal(null)
    let lastSent = 0
    const reduced = document.documentElement.dataset.motion === 'reduced'
    const h = game.start({
      canvas: el, seed: st.seed, difficulty: st.diff, reduced,
      onScore: (n) => { const t = Date.now(); if (t - lastSent > 1200) { lastSent = t; setLive((l) => ({ ...l, [p.me]: n })); void act({ type: 'score', score: n }) } },
      onEnd: (n, detail) => { setFinal({ score: n, detail }); void act({ type: 'score', score: n, final: true, detail }) },
    })
    return () => h.stop()
  }, [run, st.id, st.seed, st.diff, inGame]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { void api.arcadeBest(st.id).then((r) => setBest(r.rows.map((x) => ({ name: x.name, score: x.score })))).catch(() => undefined) }, [st.id, Object.keys(st.results).length]) // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => {
    const ids = new Set([...Object.keys(st.results), ...Object.keys(live)])
    const arr = [...ids].map((id) => ({ id, score: st.results[id]?.score ?? live[id] ?? 0, done: !!st.results[id], detail: st.results[id]?.detail ?? '' }))
    arr.sort((a, b) => (st.lower ? (a.done === b.done ? a.score - b.score : a.done ? -1 : 1) : b.score - a.score))
    return arr
  }, [st.results, live, st.lower])

  if (!game) return <div className="ar-note warn">Ce jeu n’existe pas dans cette version de l’application.</div>
  const unit = game.unit ? ' ' + game.unit : ''
  return (
    <div className="ar-solo">
      <div className="ar-solo-main">
        {inGame ? (
          <div className={'ar-stage' + (game.kind === '3d' ? ' g3' : '')}>
            <canvas ref={canvas} className="ar-stage-canvas" style={game.kind === '3d' ? { width: '100%', height: 'min(66vh, 560px)' } : { width: '100%' }} />
          </div>
        ) : <div className="ar-note">Rejoins la partie pour jouer.</div>}
        <div className="ar-note">{game.controls}. Difficulté : {st.diff}.</div>
        {final && (
          <div className="ar-final">
            <b>Ton score : {final.score}{unit}</b>{final.detail ? <span> — {final.detail}</span> : null}
            <button onClick={() => setRun((n) => n + 1)}>Rejouer</button>
          </div>
        )}
      </div>
      <aside className="ar-solo-side">
        <h4>Ce défi</h4>
        {rows.length === 0 && <div className="ar-note">Personne n’a encore joué.</div>}
        {rows.map((r, i) => (
          <div key={r.id} className="ar-lb"><span>{i + 1}.</span><b style={{ color: colorOf(p.s, r.id) }}>{nameOf(p.s, r.id)}</b><em>{r.score}{unit}{r.done ? '' : ' …'}</em></div>
        ))}
        <h4>Meilleurs scores du serveur</h4>
        {(best ?? []).length === 0 && <div className="ar-note">Aucun score pour l’instant.</div>}
        {(best ?? []).map((r, i) => <div key={i} className="ar-lb"><span>{i + 1}.</span><b>{r.name}</b><em>{r.score}{unit}</em></div>)}
      </aside>
    </div>
  )
}

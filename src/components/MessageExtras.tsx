// Éléments « riches » d'un message : sondage, jeu, message vocal, aperçu de lien.
import { useEffect, useRef, useState } from 'react'
import * as api from '../lib/api'
import { getPrefs } from '../lib/prefs'

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Erreur')

// ---------- Sondage ----------
export function PollView({ m, me, channelId, run }: { m: api.Message; me: string; channelId: string; run: (fn: () => Promise<unknown>) => void }) {
  const p = m.poll!
  const [, tick] = useState(0)
  const closed = p.closes ? p.closes < Date.now() : false
  useEffect(() => {
    if (!p.closes || closed) return
    const t = window.setTimeout(() => tick((x) => x + 1), Math.min(2 ** 30, p.closes - Date.now() + 500))
    return () => window.clearTimeout(t)
  }, [p.closes, closed])
  const total = new Set(p.options.flatMap((o) => o.voters)).size
  const mine = p.options.map((o, i) => (o.voters.includes(me) ? i : -1)).filter((i) => i >= 0)
  function vote(i: number) {
    if (closed) return
    let next: number[]
    if (p.multi) next = mine.includes(i) ? mine.filter((x) => x !== i) : [...mine, i]
    else next = mine.includes(i) ? [] : [i]
    run(() => api.votePoll(channelId, m.id, next))
  }
  return (
    <div className="poll" onClick={(e) => e.stopPropagation()}>
      <b className="poll-q">📊 {p.question}</b>
      {p.options.map((o, i) => {
        const pct = total ? Math.round((o.voters.length / total) * 100) : 0
        return (
          <button key={i} className={'poll-opt' + (mine.includes(i) ? ' mine' : '')} disabled={closed} onClick={() => vote(i)}>
            <span className="poll-bar" style={{ width: pct + '%' }} />
            <span className="poll-txt">{o.text}</span>
            <span className="poll-n">{o.voters.length} · {pct}%</span>
          </button>
        )
      })}
      <div className="muted poll-foot">
        {total} votant{total > 1 ? 's' : ''} · {p.multi ? 'plusieurs choix possibles' : 'un seul choix'} · {closed ? 'terminé' : p.closes ? `se termine à ${new Date(p.closes).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : 'sans date de fin'}
      </div>
    </div>
  )
}

// ---------- Recherche de joueurs ----------
export function LfgView({ m, me, channelId, run }: { m: api.Message; me: string; channelId: string; run: (fn: () => Promise<unknown>) => void }) {
  const l = m.lfg!
  const [, tick] = useState(0)
  useEffect(() => {
    if (!l.closes || l.closed) return
    const t = window.setTimeout(() => tick((x) => x + 1), Math.min(2 ** 30, l.closes - Date.now() + 500))
    return () => window.clearTimeout(t)
  }, [l.closes, l.closed])
  const over = l.closed || (l.closes ? l.closes < Date.now() : false)
  const inside = l.players.some((p) => p.id === me)
  const full = l.players.length >= l.slots
  return (
    <div className="lfg" onClick={(e) => e.stopPropagation()}>
      <b>🎮 {l.game}</b>
      {l.note && <div className="muted">{l.note}</div>}
      <div className="lfg-slots">
        {Array.from({ length: l.slots }, (_, i) => <span key={i} className={'lfg-slot' + (l.players[i] ? ' on' : '')} title={l.players[i]?.username || 'Place libre'}>{l.players[i] ? l.players[i].username.slice(0, 2).toUpperCase() : '+'}</span>)}
      </div>
      <div className="muted lfg-foot">{l.players.map((p) => p.username).join(', ')} · {l.players.length}/{l.slots}{over ? ' · terminé' : full ? ' · complet' : l.closes ? ` · jusqu'à ${new Date(l.closes).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''}</div>
      {!over && (
        <div className="row" style={{ gap: 6, marginTop: 6 }}>
          {!inside && !full && <button className="small" onClick={() => run(() => api.lfgAction(channelId, m.id, 'join'))}>Rejoindre</button>}
          {inside && l.host !== me && <button className="small ghost" onClick={() => run(() => api.lfgAction(channelId, m.id, 'leave'))}>Quitter</button>}
          {l.host === me && <button className="small ghost" onClick={() => run(() => api.lfgAction(channelId, m.id, 'close'))}>Fermer l'annonce</button>}
        </div>
      )}
    </div>
  )
}

// ---------- Mini-jeux ----------
const RPS: Record<string, string> = { rock: '🪨', paper: '📄', scissors: '✂️' }
export function GameView({ m, me, channelId, nameOf, run }: { m: api.Message; me: string; channelId: string; nameOf: (id: string) => string; run: (fn: () => Promise<unknown>) => void }) {
  const g = m.game!
  const play = (move: number | string) => run(() => api.playGame(channelId, m.id, move))
  if (g.type === 'ttt') {
    const symbol = (c: string) => (c === 'X' ? '❌' : c === 'O' ? '⭕' : '')
    const myTurn = g.status === 'play' && g.players[g.turn] === me
    return (
      <div className="game" onClick={(e) => e.stopPropagation()}>
        <div className="game-head">❌ {nameOf(g.players[0])} &nbsp;vs&nbsp; ⭕ {nameOf(g.players[1])}</div>
        <div className="ttt">
          {g.board.split('').map((c, i) => (
            <button key={i} disabled={!myTurn || c !== '-'} onClick={() => play(i)}>{symbol(c)}</button>
          ))}
        </div>
        <div className="muted">{g.status === 'done' ? (g.winner ? `🏆 ${nameOf(g.winner)} gagne !` : 'Égalité 🤝') : `Au tour de ${nameOf(g.players[g.turn])}`}</div>
      </div>
    )
  }
  if (g.type === 'pfc') {
    const iPlayed = g.played.includes(me)
    const isPlayer = g.players.includes(me)
    return (
      <div className="game" onClick={(e) => e.stopPropagation()}>
        <div className="game-head">✊ {nameOf(g.players[0])} &nbsp;vs&nbsp; {nameOf(g.players[1])}</div>
        {g.status === 'done' ? (
          <div>
            {g.players.map((p) => <span key={p} className="pfc-move">{nameOf(p)} {RPS[g.moves?.[p] ?? ''] ?? '?'}</span>)}
            <div className="muted">{g.winner ? `🏆 ${nameOf(g.winner)} gagne !` : 'Égalité 🤝'}</div>
          </div>
        ) : isPlayer && !iPlayed ? (
          <div className="row">{Object.entries(RPS).map(([k, e]) => <button key={k} className="ghost pfc-btn" onClick={() => play(k)}>{e}</button>)}</div>
        ) : (
          <div className="muted">{g.played.length}/2 ont joué… {iPlayed ? 'en attente de l’adversaire.' : ''}</div>
        )}
      </div>
    )
  }
  const done = g.status === 'done'
  const tried = g.tried.includes(me)
  return (
    <div className="game" onClick={(e) => e.stopPropagation()}>
      <div className="game-head">🧠 {g.q}</div>
      <div className="quiz-opts">
        {g.options.map((o, i) => (
          <button key={i} className={'ghost' + (done && g.answer === i ? ' right' : '')} disabled={done || tried} onClick={() => play(i)}>{String.fromCharCode(65 + i)}. {o}</button>
        ))}
      </div>
      <div className="muted">{done ? (g.winner ? `🏆 ${nameOf(g.winner)} a trouvé !` : 'Terminé') : tried ? 'Tu as déjà tenté ta chance… ' : `Le premier qui trouve gagne ${g.reward} 🪙`}</div>
    </div>
  )
}

// ---------- Message vocal ----------
export function AudioNote({ url, wave, dur }: { url: string; wave?: string; dur?: number }) {
  const ref = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [pos, setPos] = useState(0)
  const bars = (wave && wave.length >= 8 ? wave : '5'.repeat(32)).split('').map(Number)
  const total = dur || 1
  function toggle() {
    const a = ref.current
    if (!a) return
    if (a.paused) { a.volume = Math.min(1, getPrefs().outputVolume / 100); void a.play() } else a.pause()
  }
  return (
    <div className="audionote" onClick={(e) => e.stopPropagation()}>
      <audio ref={ref} src={url} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setPos(0) }} onTimeUpdate={(e) => setPos((e.target as HTMLAudioElement).currentTime)} />
      <button className="iconbtn an-play" onClick={toggle}>{playing ? '⏸' : '▶'}</button>
      <div className="an-wave" onClick={(e) => { const a = ref.current; if (!a) return; const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); a.currentTime = ((e.clientX - r.left) / r.width) * total }}>
        {bars.map((b, i) => <i key={i} className={i / bars.length < pos / total ? 'on' : ''} style={{ height: 4 + b * 2.6 }} />)}
      </div>
      <span className="muted an-dur">{Math.floor(total / 60)}:{String(Math.round(total) % 60).padStart(2, '0')}</span>
    </div>
  )
}

// ---------- Aperçu de lien ----------
const URL_RE = /https?:\/\/[^\s<>"')]+/i
export const firstUrl = (t: string) => (URL_RE.exec(t)?.[0] ?? '').replace(/[.,;:!?]+$/, '')
export function LinkPreviewCard({ url }: { url: string }) {
  const [p, setP] = useState<api.LinkPreview | null>(null)
  useEffect(() => {
    let live = true
    void api.getPreview(url).then((v) => live && setP(v))
    return () => { live = false }
  }, [url])
  if (!p) return null
  return (
    <a className="lpreview" href={p.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
      <div className="lp-body">
        <span className="muted">{p.site}</span>
        <b>{p.title}</b>
        {p.description && <span className="lp-desc">{p.description}</span>}
      </div>
      {p.image_url && <img src={p.image_url} alt="" loading="lazy" />}
    </a>
  )
}

// ---------- Traduction ----------
export function TranslateLine({ text }: { text: string }) {
  const [out, setOut] = useState<string | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let live = true
    api.translateText(text, 'fr').then((t) => live && setOut(t)).catch((e) => live && setErr(errMsg(e)))
    return () => { live = false }
  }, [text])
  return <div className="translated muted">🌐 {out ?? (err || 'Traduction…')}</div>
}

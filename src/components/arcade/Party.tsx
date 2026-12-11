import { useEffect, useMemo, useRef, useState } from 'react'
import { colorOf, nameOf, useCountdown, type GameProps } from '../../lib/arcade'

// ---------- Dessin & devine ----------
type Stroke = { pts: number[]; c: string; w: number }
type DS = { turn: number; drawer: string; round: number; rounds: number; deadline: number; reveal: boolean; word: string | null; hint: string; strokes: Stroke[]; guessed: Record<string, number>; feed: { u: string; t?: string; ok?: boolean }[] }
const W = 1000, H = 700
const INK = ['#ffffff', '#f23f43', '#f0b232', '#23a55a', '#00b0f4', '#5865f2', '#d946ef', '#8a5a2b', '#111318']

function paint(ctx: CanvasRenderingContext2D, st: Stroke) {
  ctx.strokeStyle = st.c
  ctx.lineWidth = st.w
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(st.pts[0], st.pts[1])
  if (st.pts.length === 2) ctx.lineTo(st.pts[0] + 0.1, st.pts[1])
  for (let i = 2; i < st.pts.length; i += 2) ctx.lineTo(st.pts[i], st.pts[i + 1])
  ctx.stroke()
}

export function DessinGame(p: GameProps) {
  const st = p.s.st as DS
  const canvas = useRef<HTMLCanvasElement>(null)
  const extra = useRef<Stroke[]>([])
  const cur = useRef<number[] | null>(null)
  const [ink, setInk] = useState(INK[0])
  const [size, setSize] = useState(6)
  const [guess, setGuess] = useState('')
  const isDrawer = st.drawer === p.me && p.s.phase === 'play' && !st.reveal
  const left = useCountdown(st.deadline, p.skew)
  const key = p.s.id + ':' + st.round

  const redraw = () => {
    const c = canvas.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    ctx.fillStyle = '#1b1f2a'
    ctx.fillRect(0, 0, W, H)
    for (const s of st.strokes) paint(ctx, s)
    for (const s of extra.current) paint(ctx, s)
    if (cur.current && cur.current.length >= 2) paint(ctx, { pts: cur.current, c: ink, w: size })
  }
  useEffect(() => { extra.current = []; redraw() }, [key, st.strokes.length]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => p.fx((d) => {
    if (d.sid !== p.s.id) return
    if (d.kind === 'stroke') { extra.current.push(d.stroke); redraw() }
    if (d.kind === 'clear') { extra.current = []; st.strokes.length = 0; redraw() }
  }), [p.s.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const pos = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect()
    return [Math.round(((e.clientX - r.left) / r.width) * W), Math.round(((e.clientY - r.top) / r.height) * H)]
  }
  const flush = () => {
    if (cur.current && cur.current.length >= 2) {
      const stroke = { pts: cur.current, c: ink, w: size }
      extra.current.push(stroke)
      void p.act({ type: 'stroke', ...stroke })
    }
    cur.current = null
  }
  const down = (e: React.PointerEvent) => {
    if (!isDrawer) return
    canvas.current?.setPointerCapture(e.pointerId)
    cur.current = pos(e)
    redraw()
  }
  const move = (e: React.PointerEvent) => {
    if (!cur.current) return
    cur.current.push(...pos(e))
    if (cur.current.length > 300) { const last = cur.current.slice(-2); flush(); cur.current = last }
    redraw()
  }
  const sorted = useMemo(() => [...p.s.players].sort((a, b) => b.score - a.score), [p.s.players])

  return (
    <div className="ar-draw">
      <div className="ar-draw-main">
        <div className="ar-draw-top">
          <span className="ar-chip">Manche {st.round} / {st.rounds}</span>
          <span className="ar-draw-word">{st.word ?? st.hint.split('').join(' ')}</span>
          <span className={'ar-clock sm' + (left <= 10 ? ' low' : '')}>{left}</span>
        </div>
        <div className="ar-note">{isDrawer ? 'Tu dessines : fais deviner ce mot sans l’écrire.' : st.reveal ? `Le mot était « ${st.word} ».` : `${nameOf(p.s, st.drawer)} dessine. Devine le mot !`}</div>
        <canvas ref={canvas} width={W} height={H} className={'ar-canvas' + (isDrawer ? ' on' : '')} onPointerDown={down} onPointerMove={move} onPointerUp={flush} onPointerCancel={flush} />
        {isDrawer && (
          <div className="ar-tools">
            {INK.map((c) => <button key={c} className={'ar-ink' + (c === ink ? ' sel' : '')} style={{ background: c }} onClick={() => setInk(c)} aria-label={'Couleur ' + c} />)}
            {[3, 7, 14, 26].map((n) => <button key={n} className={'ar-size' + (n === size ? ' sel' : '')} onClick={() => setSize(n)} aria-label={'Taille ' + n}><i style={{ width: Math.max(4, n / 1.5), height: Math.max(4, n / 1.5) }} /></button>)}
            <button className="ghost" onClick={() => { extra.current = []; st.strokes.length = 0; redraw(); void p.act({ type: 'clear' }) }}>Tout effacer</button>
          </div>
        )}
      </div>
      <aside className="ar-draw-side">
        <div className="ar-feed">
          {st.feed.map((f, i) => <div key={i}>{f.ok ? <span className="good"><b>{nameOf(p.s, f.u)}</b> a trouvé !</span> : <><b style={{ color: colorOf(p.s, f.u) }}>{nameOf(p.s, f.u)}</b> : {f.t}</>}</div>)}
        </div>
        {!isDrawer && p.s.phase === 'play' && !st.reveal && !st.guessed[p.me] && (
          <form className="ar-row" onSubmit={(e) => { e.preventDefault(); if (guess.trim()) void p.act({ type: 'guess', text: guess }); setGuess('') }}>
            <input value={guess} onChange={(e) => setGuess(e.target.value)} placeholder="Ta proposition" maxLength={40} autoComplete="off" />
            <button disabled={!guess.trim()}>Envoyer</button>
          </form>
        )}
        {st.guessed[p.me] && <div className="ar-note good">Bien joué : +{st.guessed[p.me]}</div>}
        <div className="ar-mini-rank">{sorted.map((x) => <div key={x.id}><span>{x.name}{x.id === st.drawer ? ' (dessine)' : st.guessed[x.id] ? ' ✓' : ''}</span><b>{x.score}</b></div>)}</div>
      </aside>
    </div>
  )
}

// ---------- Undercover ----------
type US = { phase: 'discuss' | 'vote'; round: number; votes: string[]; lastVote: { tally: Record<string, number>; out: { id: string; role: string } | null } | null; myVote: string | null; word: string | null; roles?: Record<string, string>; pair?: [string, string] }
export function UndercoverGame(p: GameProps) {
  const st = p.s.st as US
  const me = p.s.players.find((x) => x.id === p.me)
  const dead = !me || me.left
  return (
    <div className="ar-center">
      {st.word && <div className="ar-secret"><small>Ton mot secret</small><b>{st.word}</b></div>}
      {p.s.phase === 'play' && st.phase === 'discuss' && (
        <>
          <div className="ar-note">Manche {st.round} : chacun décrit son mot en une phrase, <b>sans le dire</b>, à l’oral dans le salon vocal. Trouvez qui a un mot différent.</div>
          {!dead && <button onClick={() => void p.act({ type: 'tovote' })}>Passer au vote</button>}
        </>
      )}
      {st.lastVote?.out && <div className="ar-note warn">{nameOf(p.s, st.lastVote.out.id)} a été éliminé : {st.lastVote.out.role === 'under' ? 'c’était l’intrus !' : 'un civil.'}</div>}
      {st.lastVote && !st.lastVote.out && <div className="ar-note">Égalité : personne n’est éliminé.</div>}
      {p.s.phase === 'play' && st.phase === 'vote' && (
        <>
          <div className="ar-note">Qui est l’intrus ? ({st.votes.length} / {p.s.players.filter((x) => !x.left).length} votes)</div>
          <div className="ar-choices">
            {p.s.players.filter((x) => !x.left && x.id !== p.me).map((x) => <button key={x.id} className={'ar-choice' + (st.myVote === x.id ? ' sel' : '')} disabled={dead || !!st.myVote} onClick={() => void p.act({ type: 'vote', target: x.id })}>{x.name}</button>)}
          </div>
        </>
      )}
      {p.s.phase === 'over' && st.roles && (
        <div className="ar-res">
          {p.s.players.map((x) => <span key={x.id} className={'ar-chip ' + (st.roles?.[x.id] === 'under' ? 'ko' : 'ok')}>{x.name} : {st.roles?.[x.id] === 'under' ? 'intrus' : 'civil'}</span>)}
          <div className="ar-note">Mots : « {st.pair?.[0]} » contre « {st.pair?.[1]} ».</div>
        </div>
      )}
      <div className="ar-who">{p.s.players.map((x) => <span key={x.id} className={'ar-chip' + (x.left ? ' ko' : '')}>{x.name}{x.left ? ' (éliminé)' : ''}</span>)}</div>
    </div>
  )
}

// ---------- Blackjack ----------
type Card = { r: string; s: string } | null
type BS = { phase: 'players' | 'dealer' | 'done'; turn: number; rounds: number; hands: Record<string, Card[]>; vals: Record<string, number>; state: Record<string, string>; dealer: Card[]; dealerVal: number | null; results: Record<string, string> | null }
const RES: Record<string, string> = { win: 'Gagné', lose: 'Perdu', push: 'Égalité', bj: 'Blackjack !' }
function Cards({ cards }: { cards: Card[] }) {
  return <div className="ar-hand">{cards.map((c, i) => <span key={i} className={'ar-pc' + (!c ? ' back' : c.s === '♥' || c.s === '♦' ? ' red' : '')}>{c ? <>{c.r}<small>{c.s}</small></> : ''}</span>)}</div>
}
export function BlackjackGame(p: GameProps) {
  const st = p.s.st as BS
  const turnId = st.turn >= 0 ? p.s.players[st.turn]?.id : null
  return (
    <div className="ar-center">
      <div className="ar-bj-dealer"><h4>Banque {st.dealerVal !== null ? `(${st.dealerVal})` : ''}</h4><Cards cards={st.dealer} /></div>
      <div className="ar-bj-players">
        {p.s.players.filter((x) => st.hands[x.id]).map((x) => (
          <div key={x.id} className={'ar-bj-p' + (turnId === x.id ? ' turn' : '')}>
            <h4 style={{ color: colorOf(p.s, x.id) }}>{x.name} ({st.vals[x.id]}) {st.state[x.id] === 'bust' ? '— dépasse' : st.state[x.id] === 'bj' ? '— blackjack' : st.state[x.id] === 'stand' ? '— reste' : ''}</h4>
            <Cards cards={st.hands[x.id]} />
            {st.results && <div className={'ar-chip ' + (st.results[x.id] === 'lose' ? 'ko' : 'ok')}>{RES[st.results[x.id]]}</div>}
          </div>
        ))}
      </div>
      {p.s.phase === 'play' && st.phase === 'players' && turnId === p.me && <div className="ar-row"><button onClick={() => void p.act({ type: 'hit' })}>Carte</button><button className="ghost" onClick={() => void p.act({ type: 'stand' })}>Rester</button></div>}
      {p.s.phase === 'play' && st.phase === 'players' && turnId !== p.me && <div className="ar-note">Tour de {nameOf(p.s, turnId ?? '')}…</div>}
      {p.s.phase === 'play' && st.phase === 'done' && (p.s.host === p.me ? <button onClick={() => void p.act({ type: 'again' })}>Manche suivante</button> : <div className="ar-note">Le lanceur relance la manche suivante.</div>)}
      <div className="ar-note">Manche {st.rounds}. Blackjack = 3 pts, victoire = 2, égalité = 1.</div>
    </div>
  )
}

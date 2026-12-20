// Salle de jeux — jeux de table (v0.17) : échecs, cartes à couleurs, poker, loup-garou.
import { askConfirm } from '../../lib/dialog'
import { useEffect, useMemo, useState } from 'react'
import { colorOf, nameOf, useCountdown, type GameProps } from '../../lib/arcade'

const myIndex = (p: GameProps) => p.s.players.findIndex((x) => x.id === p.me)
const go = (p: GameProps, a: Record<string, unknown>) => void p.act(a)

// ======================================================================== ÉCHECS
type ChessSt = { board: string[]; turn: number; white: string; check: 'w' | 'b' | null; last: [number, number] | null; captured: { w: string[]; b: string[] }; drawOffer: string | null; status: string; moves: { from: number; to: number; promo: string | null }[]; full: number }

export function Piece({ p }: { p: string }) {
  const white = p === p.toUpperCase()
  const t = p.toLowerCase()
  const fill = white ? '#f6f1e4' : '#2a2b36'
  const line = white ? '#3a3a46' : '#e8e4d6'
  return (
    <svg viewBox="0 0 45 45" className="ar-chp" aria-label={t}>
      <g fill={fill} stroke={line} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
        <path d="M9 39h27v-3.5H9z" />
        {t === 'p' && (<><circle cx="22.5" cy="13" r="5.2" /><path d="M14.5 35.5c0-9 4-10.5 4-15.5h8c0 5 4 6.5 4 15.5z" /></>)}
        {t === 'r' && (<><path d="M11 11h5v4h4v-4h5v4h4v-4h5v9H11z" /><path d="M14 35.5V22h17v13.5z" /></>)}
        {t === 'n' && (<><path d="M13 35.5c.5-8 2-11-1-14l-2-3.5 8-7 2-4 3.5 3c8 1 12 10 11.5 25.5z" /><circle cx="18" cy="15.5" r="1.3" fill={line} stroke="none" /></>)}
        {t === 'b' && (<><ellipse cx="22.5" cy="19" rx="6.2" ry="9.2" /><circle cx="22.5" cy="8" r="2.6" /><path d="M15 35.5c0-5 3-6.5 3-9h9c0 2.5 3 4 3 9z" /><path d="M22.5 13v8M18.5 17h8" fill="none" /></>)}
        {t === 'q' && (<><path d="M10.5 35.5 8 16l8 8 3-13 3.5 13 3.5-13 3 13 8-8-2.5 19.5z" />{[[8, 14], [19, 9], [26, 9], [37, 14]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.3" />)}</>)}
        {t === 'k' && (<><path d="M13 35.5c0-8 3-11.5 9.5-14 6.5 2.5 9.5 6 9.5 14z" /><path d="M21 5h3v4h4v3h-4v4h-3v-4h-4V9h4z" /><ellipse cx="22.5" cy="21.5" rx="9" ry="3" /></>)}
      </g>
    </svg>
  )
}

export function ChessGame(p: GameProps) {
  const st = p.s.st as ChessSt
  const me = myIndex(p)
  const iWhite = p.s.players[0]?.id === p.me
  const flip = me >= 0 && !iWhite
  const mine = p.s.phase === 'play' && me === st.turn
  const [sel, setSel] = useState<number | null>(null)
  const [promo, setPromo] = useState<{ from: number; to: number } | null>(null)
  useEffect(() => { setSel(null); setPromo(null) }, [st.board])
  const from = useMemo(() => new Set(st.moves.map((m) => m.from)), [st.moves])
  const targets = useMemo(() => new Set(st.moves.filter((m) => m.from === sel).map((m) => m.to)), [st.moves, sel])
  const kingSq = st.check ? st.board.indexOf(st.check === 'w' ? 'K' : 'k') : -1
  const order = [...Array(64).keys()]
  if (flip) order.reverse()
  const click = (i: number) => {
    if (!mine) return
    if (sel !== null && targets.has(i)) {
      const opts = st.moves.filter((m) => m.from === sel && m.to === i)
      if (opts.length > 1) { setPromo({ from: sel, to: i }); return }
      setSel(null); go(p, { type: 'move', from: sel, to: i }); return
    }
    setSel(from.has(i) ? i : null)
  }
  const white = p.s.players[0], black = p.s.players[1]
  const bar = (pl: typeof white, col: 'w' | 'b') => (
    <div className={'ar-chbar' + ((st.turn === (col === 'w' ? 0 : 1)) && p.s.phase === 'play' ? ' on' : '')}>
      <span className={'ar-chdot ' + col} /><b style={{ color: colorOf(p.s, pl?.id ?? '') }}>{pl?.name}</b>
      <span className="ar-chcap">{st.captured[col].map((c, k) => <i key={k}><Piece p={c} /></i>)}</span>
    </div>
  )
  return (
    <div className="ar-center">
      {bar(flip ? white : black, flip ? 'w' : 'b')}
      <div className="ar-chboard">
        {order.map((i) => {
          const x = i % 8, y = (i / 8) | 0, pc = st.board[i]
          const cls = 'ar-chsq ' + ((x + y) % 2 ? 'dk' : 'lt') + (sel === i ? ' sel' : '') + (targets.has(i) ? ' hint' : '') + (st.last && (st.last[0] === i || st.last[1] === i) ? ' last' : '') + (kingSq === i ? ' check' : '')
          return (
            <button key={i} className={cls} onClick={() => click(i)} disabled={!mine || (!from.has(i) && !targets.has(i))} aria-label={String.fromCharCode(97 + x) + (8 - y)}>
              {pc !== ' ' && <Piece p={pc} />}
              {targets.has(i) && pc === ' ' && <u className="ar-chdotm" />}
              {(flip ? y === 0 : y === 7) && <small className="ar-chfile">{String.fromCharCode(97 + x)}</small>}
              {(flip ? x === 7 : x === 0) && <small className="ar-chrank">{8 - y}</small>}
            </button>
          )
        })}
        {promo && (
          <div className="ar-chpromo">
            <span>Promotion en :</span>
            {(['q', 'r', 'b', 'n'] as const).map((k) => <button key={k} onClick={() => { go(p, { type: 'move', from: promo.from, to: promo.to, promo: k }); setPromo(null); setSel(null) }}><Piece p={iWhite ? k.toUpperCase() : k} /></button>)}
          </div>
        )}
      </div>
      {bar(flip ? black : white, flip ? 'b' : 'w')}
      <div className="ar-note">
        {p.s.phase === 'play' ? (mine ? (st.check ? 'Échec ! À toi de jouer.' : 'À toi de jouer.') : st.check ? 'Échec au roi adverse…' : 'Tour de l’adversaire…') : ''}
        {me >= 0 && p.s.phase === 'play' && <span> · Coup {st.full}</span>}
      </div>
      {me >= 0 && p.s.phase === 'play' && (
        <div className="ar-row">
          {st.drawOffer && st.drawOffer !== p.me ? (<><span className="ar-note">Nulle proposée :</span><button onClick={() => go(p, { type: 'draw' })}>Accepter</button><button className="ghost" onClick={() => go(p, { type: 'refuse' })}>Refuser</button></>) : (
            <><button className="ghost" disabled={st.drawOffer === p.me} onClick={() => go(p, { type: 'draw' })}>{st.drawOffer === p.me ? 'Nulle proposée…' : 'Proposer nulle'}</button><button className="ghost danger" onClick={() => { void (async () => { if ((await askConfirm('Abandonner la partie ?'))) go(p, { type: 'resign' }) })()}}>Abandonner</button></>
          )}
        </div>
      )}
    </div>
  )
}

// ======================================================================== CARTES À COULEURS
type CCard = { c: 'R' | 'J' | 'V' | 'B' | 'N'; v: string }
type CartesSt = { top: CCard; color: 'R' | 'J' | 'V' | 'B'; dir: number; turn: number; pile: number; hand: CCard[]; drawn: number | null; log: string[]; counts: Record<string, number>; hands?: Record<string, CCard[]> }
const CC_COL: Record<string, string> = { R: '#d93f3f', J: '#e9b824', V: '#2f9e4f', B: '#2f68d8', N: '#22232b' }
const CC_NAME: Record<string, string> = { R: 'rouge', J: 'jaune', V: 'vert', B: 'bleu' }
const ccLabel = (v: string) => ({ S: '⊘', R: '⇄', D: '+2', W: '★', F: '+4' } as Record<string, string>)[v] ?? v
function PlayCard({ c, small, dim, hot, onClick }: { c: CCard; small?: boolean; dim?: boolean; hot?: boolean; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag className={'ar-cc' + (small ? ' sm' : '') + (dim ? ' dim' : '') + (hot ? ' hot' : '') + (c.c === 'N' ? ' wild' : '')} style={{ background: c.c === 'N' ? undefined : CC_COL[c.c] }} onClick={onClick} aria-label={(c.c === 'N' ? 'joker' : CC_NAME[c.c]) + ' ' + ccLabel(c.v)}>
      <i className="tl">{ccLabel(c.v)}</i>
      <b>{ccLabel(c.v)}</b>
      <i className="br">{ccLabel(c.v)}</i>
    </Tag>
  )
}
export function CartesGame(p: GameProps) {
  const st = p.s.st as CartesSt
  const me = myIndex(p)
  const mine = p.s.phase === 'play' && me === st.turn
  const [pick, setPick] = useState<number | null>(null)
  useEffect(() => setPick(null), [st.turn, st.hand.length])
  const ok = (c: CCard) => c.c === 'N' || c.c === st.color || c.v === st.top.v
  const playable = (c: CCard, i: number) => mine && ok(c) && (st.drawn === null || st.drawn === i)
  const play = (i: number) => {
    if (st.hand[i].c === 'N') { setPick(i); return }
    go(p, { type: 'play', i })
  }
  const cur = p.s.players[st.turn]
  return (
    <div className="ar-center ar-ccwrap">
      <div className="ar-ccopp">
        {p.s.players.filter((x) => x.id !== p.me).map((x) => (
          <div key={x.id} className={'ar-ccp' + (p.s.players[st.turn]?.id === x.id && p.s.phase === 'play' ? ' on' : '') + (x.left ? ' off' : '')}>
            <b style={{ color: colorOf(p.s, x.id) }}>{x.name}</b>
            <span className="ar-cccount">{st.hands ? st.hands[x.id]?.length : st.counts[x.id]} carte{(st.counts[x.id] ?? 0) > 1 ? 's' : ''}</span>
            <span className="ar-ccmini">{Array.from({ length: Math.min(st.counts[x.id] ?? 0, 10) }, (_, k) => <i key={k} />)}</span>
          </div>
        ))}
      </div>
      <div className="ar-ccmid">
        <button className="ar-cc back" disabled={!mine || st.drawn !== null} onClick={() => go(p, { type: 'draw' })} aria-label="Piocher"><b>{st.pile}</b></button>
        <div className="ar-cctop">
          <PlayCard c={st.top} />
          <span className="ar-ccring" style={{ background: CC_COL[st.color] }} title={'Couleur : ' + CC_NAME[st.color]} />
        </div>
        <div className="ar-ccdir" title="Sens du jeu">{st.dir > 0 ? '↻' : '↺'}</div>
      </div>
      <div className="ar-note">{st.log.join(' ')}</div>
      <div className="ar-turn">{p.s.phase === 'play' ? (mine ? (st.drawn !== null ? 'Joue la carte piochée ou passe.' : 'À toi de jouer : pose une carte ou pioche.') : `Tour de ${cur?.name ?? '…'}`) : ''}</div>
      {me >= 0 && (
        <div className="ar-cchand">
          {st.hand.map((c, i) => <PlayCard key={i} c={c} dim={mine && !playable(c, i)} hot={playable(c, i)} onClick={playable(c, i) ? () => play(i) : undefined} />)}
        </div>
      )}
      {mine && st.drawn !== null && <button className="ghost" onClick={() => go(p, { type: 'pass' })}>Passer</button>}
      {pick !== null && (
        <div className="ar-ccpick"><span>Choisis la couleur :</span>{(['R', 'J', 'V', 'B'] as const).map((k) => <button key={k} style={{ background: CC_COL[k] }} aria-label={CC_NAME[k]} onClick={() => { go(p, { type: 'play', i: pick, color: k }); setPick(null) }} />)}<button className="ghost" onClick={() => setPick(null)}>Annuler</button></div>
      )}
    </div>
  )
}

// ======================================================================== POKER
type PCard = { r: string; s: string } | null
type PokerSt = {
  hand: number; dealer: number; stage: string; board: PCard[]; pot: number; curBet: number; minRaise: number; turn: number; deadline: number; sb: number; bb: number; log: string[]
  results: { id: string; won: number; hand: string | null }[] | null; nextAt: number
  me: { hole: PCard[]; toCall: number }
  seats: Record<string, { chips: number; bet: number; folded: boolean; allin: boolean; out: boolean; hole: PCard[] }>
}
function Pc({ c, big }: { c: PCard; big?: boolean }) {
  if (!c) return <span className={'ar-pc back' + (big ? ' big' : '')} />
  return <span className={'ar-pc' + (big ? ' big' : '') + (c.s === '♥' || c.s === '♦' ? ' red' : '')}>{c.r}<small>{c.s}</small></span>
}
const STAGE: Record<string, string> = { preflop: 'Avant le flop', flop: 'Flop', turn: 'Turn', river: 'River', showdown: 'Abattage' }
export function PokerGame(p: GameProps) {
  const st = p.s.st as PokerSt
  const me = myIndex(p)
  const mine = p.s.phase === 'play' && me === st.turn && st.stage !== 'showdown'
  const seat = st.seats[p.me]
  const maxTo = seat ? seat.bet + seat.chips : 0
  const minTo = Math.min(maxTo, st.curBet + st.minRaise)
  const [to, setTo] = useState(minTo)
  useEffect(() => setTo(Math.max(minTo, Math.min(maxTo, st.curBet + st.minRaise))), [st.curBet, st.minRaise, st.turn, st.hand, minTo, maxTo])
  const left = useCountdown(st.deadline, p.skew)
  const next = useCountdown(st.nextAt, p.skew)
  const canRaise = seat && seat.chips > st.me.toCall
  return (
    <div className="ar-center ar-pk">
      <div className="ar-pktable">
        <div className="ar-pkinfo">Main {st.hand} · blindes {st.sb}/{st.bb} · {STAGE[st.stage]}</div>
        <div className="ar-pkboard">{Array.from({ length: 5 }, (_, i) => st.board[i] ? <Pc key={i} c={st.board[i]} big /> : <span key={i} className="ar-pc slot big" />)}</div>
        <div className="ar-pkpot">Pot : <b>{st.pot}</b></div>
      </div>
      <div className="ar-pkseats">
        {p.s.players.map((pl, i) => {
          const sd = st.seats[pl.id]
          if (!sd) return null
          const turn = st.turn === i && st.stage !== 'showdown' && p.s.phase === 'play'
          const won = st.results?.find((r) => r.id === pl.id)
          return (
            <div key={pl.id} className={'ar-pks' + (turn ? ' turn' : '') + (sd.folded ? ' folded' : '') + (sd.out ? ' out' : '') + (won ? ' won' : '')}>
              <div className="ar-pkname"><b style={{ color: colorOf(p.s, pl.id) }}>{pl.name}</b>{st.dealer === i && <em title="Bouton du donneur">D</em>}</div>
              <div className="ar-pkcards">{sd.hole.length ? sd.hole.map((c, k) => <Pc key={k} c={c} />) : null}</div>
              <div className="ar-pkchips">{sd.out ? 'éliminé' : sd.chips + ' jetons'}{sd.allin && !sd.out ? ' · TAPIS' : ''}{sd.folded && !sd.out ? ' · couché' : ''}</div>
              {sd.bet > 0 && <div className="ar-pkbet">mise {sd.bet}</div>}
              {won && <div className="ar-pkwin">+{won.won}{won.hand ? ' · ' + won.hand : ''}</div>}
              {turn && <div className="ar-pktimer">{left}s</div>}
            </div>
          )
        })}
      </div>
      <div className="ar-note">{st.log.join(' ')}</div>
      {st.stage === 'showdown' && p.s.phase === 'play' && <div className="ar-row"><span className="ar-note">Main suivante dans {next}s</span><button onClick={() => go(p, { type: 'next' })}>Main suivante</button></div>}
      {me >= 0 && st.me.hole.length > 0 && <div className="ar-pkmine">{st.me.hole.map((c, k) => <Pc key={k} c={c} big />)}</div>}
      {mine && seat && (
        <div className="ar-pkact">
          <button className="ghost danger" onClick={() => go(p, { type: 'fold' })}>Se coucher</button>
          {st.me.toCall > 0 ? <button onClick={() => go(p, { type: 'call' })}>Suivre {Math.min(st.me.toCall, seat.chips)}</button> : <button onClick={() => go(p, { type: 'check' })}>Checker</button>}
          {canRaise && (
            <div className="ar-pkraise">
              <input type="range" min={minTo} max={maxTo} step={Math.max(1, Math.floor(st.bb / 2))} value={to} onChange={(e) => setTo(Number(e.target.value))} />
              <button onClick={() => go(p, to >= maxTo ? { type: 'allin' } : { type: 'raise', to })}>{to >= maxTo ? 'Tapis ' + maxTo : (st.curBet ? 'Relancer à ' : 'Miser ') + to}</button>
              <span className="ar-pkq"><button className="ghost" onClick={() => setTo(Math.min(maxTo, Math.max(minTo, st.curBet + Math.floor(st.pot / 2))))}>½ pot</button><button className="ghost" onClick={() => setTo(Math.min(maxTo, Math.max(minTo, st.curBet + st.pot)))}>Pot</button><button className="ghost" onClick={() => go(p, { type: 'allin' })}>Tapis</button></span>
            </div>
          )}
          {!canRaise && seat.chips > 0 && st.me.toCall > 0 && <span className="ar-note">Il ne te reste pas assez pour relancer.</span>}
        </div>
      )}
      {me >= 0 && !mine && p.s.phase === 'play' && st.stage !== 'showdown' && <div className="ar-note">Tour de {nameOf(p.s, p.s.players[st.turn]?.id ?? '')}…</div>}
    </div>
  )
}

// ======================================================================== LOUP-GAROU
type WolfSt = {
  phase: 'night' | 'dawn' | 'discuss' | 'vote' | 'hunter'; step: string; day: number; deadline: number; log: string[]
  me: { role: string | null; alive: boolean }
  players: { id: string; alive: boolean; role: string | null; by: string | null }[]
  ready: string[]; voted: string[]; myVote: string | null
  wolves?: string[]; wolfVotes?: Record<string, string>; seen?: Record<string, string>
  victim?: string | null; potions?: { heal: boolean; poison: boolean }; witchDone?: boolean; hunter?: string | null; roles?: Record<string, string>
}
const ROLE: Record<string, { n: string; d: string; e: string }> = {
  loup: { n: 'Loup-garou', e: '🐺', d: 'Chaque nuit, avec les autres loups, tu choisis qui dévorer. Le jour, fais semblant d’être innocent.' },
  villageois: { n: 'Villageois', e: '🧑‍🌾', d: 'Tu n’as aucun pouvoir. Écoute, discute et vote pour éliminer les loups.' },
  voyante: { n: 'Voyante', e: '🔮', d: 'Chaque nuit, tu découvres le vrai rôle d’un joueur. Aide le village sans te faire repérer.' },
  sorciere: { n: 'Sorcière', e: '🧪', d: 'Tu as une potion de soin et une potion de poison, à usage unique. Une seule par nuit.' },
  chasseur: { n: 'Chasseur', e: '🏹', d: 'Si tu meurs, tu emportes immédiatement un joueur avec toi.' },
}
const BY: Record<string, string> = { loups: 'dévoré', vote: 'éliminé par le vote', sorciere: 'empoisonné', chasseur: 'abattu', parti: 'a quitté' }
export function LoupsGame(p: GameProps) {
  const st = p.s.st as WolfSt
  const left = useCountdown(st.deadline, p.skew)
  const role = st.me.role ? ROLE[st.me.role] : null
  const me = st.me.role
  const alive = st.players.filter((x) => x.alive)
  const night = st.phase === 'night' || st.phase === 'dawn'
  const [witchTarget, setWitchTarget] = useState(false)
  const nm = (id: string) => nameOf(p.s, id)
  const over = p.s.phase === 'over'
  const wolfTurn = st.phase === 'night' && st.step === 'loups' && me === 'loup' && st.me.alive
  const seerTurn = st.phase === 'night' && st.step === 'voyante' && me === 'voyante' && st.me.alive
  const witchTurn = st.phase === 'night' && st.step === 'sorciere' && me === 'sorciere' && st.me.alive && !st.witchDone
  const hunterTurn = st.phase === 'hunter' && st.hunter === p.me
  const voteTurn = st.phase === 'vote' && st.me.alive
  const STEP: Record<string, string> = { loups: 'Les loups-garous se réveillent…', voyante: 'La voyante se réveille…', sorciere: 'La sorcière se réveille…', dawn: 'Le jour se lève…', discuss: 'Débat du village', vote: 'Vote du village', chasseur: 'Le chasseur peut tirer' }
  const pickBtn = (x: WolfSt['players'][number]): { label: string; fn: () => void } | null => {
    if (!x.alive || over) return null
    if (wolfTurn && !(st.wolves ?? []).includes(x.id)) return { label: st.wolfVotes?.[p.me] === x.id ? 'Choisi ✓' : 'Dévorer', fn: () => go(p, { type: 'wolfvote', target: x.id }) }
    if (seerTurn && x.id !== p.me && !st.seen?.[x.id]) return { label: 'Regarder', fn: () => go(p, { type: 'look', target: x.id }) }
    if (witchTurn && witchTarget && x.id !== p.me) return { label: 'Empoisonner', fn: () => { go(p, { type: 'poison', target: x.id }); setWitchTarget(false) } }
    if (hunterTurn) return { label: 'Tirer', fn: () => go(p, { type: 'shoot', target: x.id }) }
    if (voteTurn && x.id !== p.me) return { label: st.myVote === x.id ? 'Voté ✓' : 'Voter', fn: () => go(p, { type: 'vote', target: x.id }) }
    return null
  }
  return (
    <div className={'ar-center ar-wf' + (night ? ' night' : '')}>
      <div className="ar-wfhead">
        <b>{night ? '🌙' : '☀️'} {st.phase === 'night' || st.phase === 'dawn' ? `Nuit ${st.day}` : `Jour ${st.day}`}</b>
        <span>{STEP[st.step] ?? ''}</span>
        {!over && st.deadline > 0 && <em>{left}s</em>}
      </div>
      {role && (
        <div className={'ar-wfrole ' + (st.me.alive ? '' : 'dead')}>
          <span className="e">{role.e}</span>
          <div><b>{role.n}</b>{!st.me.alive && <i> — mort(e)</i>}<p>{role.d}</p></div>
        </div>
      )}
      <div className="ar-wfgrid">
        {st.players.map((x) => {
          const b = pickBtn(x)
          const known = st.roles?.[x.id] ?? x.role ?? st.seen?.[x.id] ?? (st.wolves?.includes(x.id) ? 'loup' : null)
          const votes = st.phase === 'vote' ? st.voted.includes(x.id) : false
          return (
            <div key={x.id} className={'ar-wfp' + (x.alive ? '' : ' dead') + (x.id === p.me ? ' me' : '')}>
              <b style={{ color: colorOf(p.s, x.id) }}>{nm(x.id)}{x.id === p.me ? ' (toi)' : ''}</b>
              <small>{x.alive ? (votes ? 'a voté' : st.phase === 'discuss' && st.ready.includes(x.id) ? 'prêt à voter' : 'en vie') : (BY[x.by ?? ''] ?? 'mort(e)')}</small>
              {known && <span className="ar-wfrl">{ROLE[known]?.e} {ROLE[known]?.n}</span>}
              {st.wolfVotes && Object.entries(st.wolfVotes).some(([, t]) => t === x.id) && <span className="ar-wfrl">🐺 ×{Object.values(st.wolfVotes).filter((t) => t === x.id).length}</span>}
              {b && <button onClick={b.fn}>{b.label}</button>}
            </div>
          )
        })}
      </div>
      {witchTurn && (
        <div className="ar-row ar-wfwitch">
          <span className="ar-note">Victime des loups : <b>{st.victim ? nm(st.victim) : 'personne'}</b></span>
          {st.potions?.heal && st.victim && <button onClick={() => go(p, { type: 'heal' })}>Soigner</button>}
          {st.potions?.poison && <button className="ghost" onClick={() => setWitchTarget((v) => !v)}>{witchTarget ? 'Choisis une cible ci-dessus' : 'Empoisonner…'}</button>}
          <button className="ghost" onClick={() => go(p, { type: 'skip' })}>Ne rien faire</button>
        </div>
      )}
      {st.phase === 'discuss' && st.me.alive && (
        <div className="ar-row"><button onClick={() => go(p, { type: 'tovote' })} disabled={st.ready.includes(p.me)}>{st.ready.includes(p.me) ? 'En attente des autres…' : 'Passer au vote'}</button><span className="ar-note">{st.ready.length}/{alive.length} prêts — parlez en vocal !</span></div>
      )}
      {st.phase === 'vote' && st.me.alive && <div className="ar-row"><button className="ghost" onClick={() => go(p, { type: 'vote', target: null })}>{st.voted.includes(p.me) && st.myVote === null ? 'Abstention ✓' : 'S’abstenir'}</button></div>}
      {!st.me.alive && !over && <div className="ar-note">Tu es mort(e) : tu ne peux plus parler ni voter. Regarde la suite en silence.</div>}
      {night && !wolfTurn && !seerTurn && !witchTurn && st.me.alive && <div className="ar-note">Tu dors… ferme les yeux.</div>}
      <ul className="ar-wflog">{st.log.slice(-6).map((l, i) => <li key={i}>{l}</li>)}</ul>
    </div>
  )
}

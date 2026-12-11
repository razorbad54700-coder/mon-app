import { useEffect, useRef, useState } from 'react'
import { colorOf, nameOf, useCountdown, type GameProps } from '../../lib/arcade'

const myTurn = (p: GameProps, turn: number) => p.s.phase === 'play' && p.s.players[turn]?.id === p.me
function TurnBar({ p, turn }: { p: GameProps; turn: number }) {
  const cur = p.s.players[turn]
  if (p.s.phase !== 'play' || !cur) return null
  return <div className="ar-turn"><span className="ar-dot" style={{ background: colorOf(p.s, cur.id) }} />{cur.id === p.me ? 'À toi de jouer' : `Tour de ${cur.name}`}</div>
}
function TimeBar({ deadline, limit, skew }: { deadline: number; limit: number; skew: GameProps['skew'] }) {
  const left = useCountdown(deadline, skew)
  return <div className="ar-time" title={`${left} s`}><i style={{ width: `${Math.min(100, (left / limit) * 100)}%` }} /><span>{left} s</span></div>
}

// ---------- Quiz (choix, texte) ----------
type QS = { i: number; n: number; q: string; big: string; kind: 'choice' | 'text'; choices: string[] | null; deadline: number; limit: number; reveal: boolean; cat: string; answered: Record<string, number>; mine: { v: number | string; ok: boolean; pts: number } | null; correct?: number | string; results?: Record<string, { ok: boolean; v: number | string; pts: number }> }
export function QuizGame(p: GameProps) {
  const st = p.s.st as QS
  const [txt, setTxt] = useState('')
  const [bad, setBad] = useState(false)
  useEffect(() => { setTxt(''); setBad(false) }, [st.i])
  if (p.s.phase === 'over') return null
  const submit = async () => {
    const v = txt.trim()
    if (!v) return
    await p.act({ type: 'answer', v })
    setTxt('')
    setBad(true)
  }
  const done = !!st.mine && (st.kind === 'choice' || st.mine.ok)
  return (
    <div className="ar-quiz">
      <div className="ar-quiz-head"><span>Question {st.i + 1} / {st.n}</span>{st.cat && <span className="ar-chip">{st.cat}</span>}</div>
      <TimeBar deadline={st.deadline} limit={st.limit} skew={p.skew} />
      {st.big && <div className={'ar-big' + (st.kind === 'text' ? ' mono' : '')}>{st.big}</div>}
      <h3 className="ar-q">{st.q}</h3>
      {st.kind === 'choice' && (
        <div className="ar-choices">
          {st.choices?.map((c, k) => {
            const mineSel = st.mine && st.mine.v === k
            const cls = st.reveal ? (k === st.correct ? ' good' : mineSel ? ' bad' : ' dim') : mineSel ? ' sel' : ''
            return <button key={k} className={'ar-choice' + cls} disabled={!!st.mine || st.reveal} onClick={() => void p.act({ type: 'answer', v: k })}>{c}</button>
          })}
        </div>
      )}
      {st.kind === 'text' && (
        <form className="ar-row" onSubmit={(e) => { e.preventDefault(); void submit() }}>
          <input autoFocus value={txt} onChange={(e) => { setTxt(e.target.value); setBad(false) }} placeholder="Ta réponse" disabled={done || st.reveal} maxLength={40} />
          <button disabled={done || st.reveal || !txt.trim()}>Valider</button>
        </form>
      )}
      {st.kind === 'text' && bad && !done && !st.reveal && <div className="ar-note warn">Ce n’est pas ça, essaie encore.</div>}
      {done && !st.reveal && <div className="ar-note">Réponse envoyée. On attend les autres…</div>}
      {st.reveal && (
        <div className="ar-reveal">
          {st.kind === 'text' && <div>Réponse : <b>{String(st.correct)}</b></div>}
          <div className="ar-res">
            {p.s.players.filter((x) => !x.left).map((x) => {
              const r = st.results?.[x.id]
              return <span key={x.id} className={'ar-chip ' + (r?.ok ? 'ok' : 'ko')}>{x.name} {r?.ok ? `+${r.pts}` : r ? 'raté' : '—'}</span>
            })}
          </div>
        </div>
      )}
      {!st.reveal && <div className="ar-who">{p.s.players.filter((x) => !x.left).map((x) => <span key={x.id} className={'ar-chip' + (x.id in st.answered ? ' ok' : '')}>{x.name}</span>)}</div>}
    </div>
  )
}

// ---------- Pendu ----------
const GALLOWS = [
  'M10 190h120', 'M40 190V20', 'M40 20h80', 'M120 20v25', 'M120 45a14 14 0 1 0 .01 0', 'M120 73v55', 'M120 85l-24 24 M120 85l24 24', 'M120 128l-22 34 M120 128l22 34',
]
export function PenduGame(p: GameProps) {
  const st = p.s.st as { theme: string; mask: string; guessed: string[]; wrong: number; max: number; turn: number }
  const mine = myTurn(p, st.turn)
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
  const shown = Math.min(GALLOWS.length, Math.ceil((st.wrong / st.max) * GALLOWS.length))
  return (
    <div className="ar-center">
      <TurnBar p={p} turn={st.turn} />
      <div className="ar-hang">
        <svg viewBox="0 0 160 200" width="180" height="220" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round">
          {GALLOWS.slice(0, shown).map((d, i) => <path key={i} d={d} />)}
        </svg>
        <div>
          <div className="ar-chip">Thème : {st.theme}</div>
          <div className="ar-word">{st.mask.split('').map((c, i) => <span key={i}>{c === '_' ? '' : c}</span>)}</div>
          <div className="ar-note">{st.max - st.wrong} erreur{st.max - st.wrong > 1 ? 's' : ''} possible{st.max - st.wrong > 1 ? 's' : ''}</div>
        </div>
      </div>
      <div className="ar-keys">
        {letters.map((l) => {
          const used = st.guessed.includes(l)
          const inWord = used && st.mask.includes(l)
          return <button key={l} className={'ar-key' + (used ? (inWord ? ' good' : ' bad') : '')} disabled={!mine || used} onClick={() => void p.act({ type: 'letter', letter: l })}>{l}</button>
        })}
      </div>
    </div>
  )
}

// ---------- Memory ----------
export function MemoryGame(p: GameProps) {
  const st = p.s.st as { w: number; h: number; turn: number; n: number; open: [number, string][]; matched: Record<number, [string, string]> }
  const mine = myTurn(p, st.turn)
  const open = new Map(st.open)
  return (
    <div className="ar-center">
      <TurnBar p={p} turn={st.turn} />
      <div className="ar-board mem" style={{ gridTemplateColumns: `repeat(${st.w}, 1fr)`, maxWidth: st.w * 84 }}>
        {Array.from({ length: st.n }, (_, i) => {
          const m = st.matched[i]
          const face = m ? m[0] : open.get(i)
          return (
            <button key={i} className={'ar-card' + (face ? ' up' : '') + (m ? ' done' : '')} style={m ? { borderColor: colorOf(p.s, m[1]) } : undefined} disabled={!mine || !!face} onClick={() => void p.act({ type: 'flip', i })}>
              <span>{face ?? ''}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ---------- Pierre-feuille-ciseaux ----------
const PFC_LABEL: Record<string, string> = { pierre: 'Pierre', feuille: 'Feuille', ciseaux: 'Ciseaux' }
const PFC_GLYPH: Record<string, string> = { pierre: '✊', feuille: '✋', ciseaux: '✌️' }
export function PfcGame(p: GameProps) {
  const st = p.s.st as { target: number; wins: Record<string, number>; round: number; last: { picks: Record<string, string>; winner: string | null } | null; picked: string[] }
  const picked = st.picked.includes(p.me)
  const spectator = !p.s.players.some((x) => x.id === p.me)
  return (
    <div className="ar-center">
      <div className="ar-score2">{p.s.players.map((x) => <b key={x.id} style={{ color: colorOf(p.s, x.id) }}>{x.name} : {st.wins[x.id] ?? 0}</b>)}</div>
      <div className="ar-note">Première à {st.target} manches gagnantes.</div>
      {st.last && (
        <div className="ar-pfc-last">
          {p.s.players.map((x) => <div key={x.id} className={st.last?.winner === x.id ? 'win' : ''}><span>{PFC_GLYPH[st.last?.picks[x.id] ?? '']}</span><small>{x.name}</small></div>)}
          <div className="ar-note">{st.last.winner ? `${nameOf(p.s, st.last.winner)} gagne la manche` : 'Égalité, on rejoue'}</div>
        </div>
      )}
      {p.s.phase === 'play' && !spectator && (
        <div className="ar-row">
          {Object.keys(PFC_LABEL).map((k) => <button key={k} className="ar-pfc" disabled={picked} onClick={() => void p.act({ type: 'pick', v: k })}><span>{PFC_GLYPH[k]}</span>{PFC_LABEL[k]}</button>)}
        </div>
      )}
      {picked && p.s.phase === 'play' && <div className="ar-note">Choix verrouillé. En attente de l’adversaire…</div>}
    </div>
  )
}

// ---------- Devine le nombre ----------
export function NombreGame(p: GameProps) {
  const st = p.s.st as { hi: number; feed: { u: string; n: number; r: number }[]; tries: Record<string, number>; answer: number | null }
  const [v, setV] = useState('')
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [st.feed.length])
  const lo = Math.max(1, ...st.feed.filter((f) => f.r === 1).map((f) => f.n + 1)), hi = Math.min(st.hi, ...st.feed.filter((f) => f.r === -1).map((f) => f.n - 1))
  return (
    <div className="ar-center">
      <h3 className="ar-q">Je pense à un nombre entre 1 et {st.hi}</h3>
      <div className="ar-chip">Entre {lo} et {hi}</div>
      <div className="ar-feed">
        {st.feed.map((f, i) => <div key={i}><b style={{ color: colorOf(p.s, f.u) }}>{nameOf(p.s, f.u)}</b> : {f.n} {f.r === 0 ? '— trouvé !' : f.r === 1 ? '— plus grand' : '— plus petit'}</div>)}
        <div ref={end} />
      </div>
      {p.s.phase === 'play' && (
        <form className="ar-row" onSubmit={(e) => { e.preventDefault(); const n = Number(v); if (n) void p.act({ type: 'guess', n }); setV('') }}>
          <input type="number" inputMode="numeric" min={1} max={st.hi} value={v} onChange={(e) => setV(e.target.value)} placeholder="Ton nombre" autoFocus />
          <button disabled={!v}>Proposer</button>
        </form>
      )}
      {st.answer !== null && <div className="ar-note">C’était {st.answer}.</div>}
    </div>
  )
}

// ---------- Chaîne de mots ----------
export function ChaineGame(p: GameProps) {
  const st = p.s.st as { turn: number; last: string; deadline: number; history: { u: string; w: string; out?: boolean }[]; out: string[]; n: number }
  const [v, setV] = useState('')
  const mine = myTurn(p, st.turn)
  const left = useCountdown(st.deadline, p.skew)
  const need = st.last ? st.last.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z]/g, '').slice(-1).toUpperCase() : ''
  return (
    <div className="ar-center">
      <TurnBar p={p} turn={st.turn} />
      <div className="ar-big">{st.last || 'Lance un mot'}</div>
      {need && <div className="ar-note">Le prochain mot commence par <b>{need}</b></div>}
      <div className={'ar-clock' + (left <= 5 ? ' low' : '')}>{left}</div>
      <div className="ar-feed small">
        {[...st.history].reverse().slice(0, 8).map((h, i) => <div key={i}>{h.out ? <span className="warn">{nameOf(p.s, h.u)} est éliminé</span> : <><b style={{ color: colorOf(p.s, h.u) }}>{nameOf(p.s, h.u)}</b> : {h.w}</>}</div>)}
      </div>
      {mine && (
        <form className="ar-row" onSubmit={(e) => { e.preventDefault(); const w = v.trim(); if (w) void p.act({ type: 'word', word: w }); setV('') }}>
          <input autoFocus value={v} onChange={(e) => setV(e.target.value)} placeholder="Un mot" maxLength={30} />
          <button disabled={!v.trim()}>Envoyer</button>
        </form>
      )}
    </div>
  )
}

// ---------- Course de frappe ----------
export function FrappeGame(p: GameProps) {
  const st = p.s.st as { phrase: string; startAt: number; endAt: number; progress: Record<string, number>; done: Record<string, { ms: number; wpm: number }> }
  const [txt, setTxt] = useState('')
  const [live, setLive] = useState<Record<string, number>>({})
  const last = useRef(0)
  useEffect(() => p.fx((d) => { if (d.kind === 'progress' && d.sid === p.s.id) setLive((l) => ({ ...l, [d.u]: d.p })) }), [p.s.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const toStart = useCountdown(st.startAt, p.skew)
  const started = Date.now() + p.skew.current >= st.startAt
  const finished = !!st.done[p.me]
  const spectator = !p.s.players.some((x) => x.id === p.me)
  const phrase = st.phrase
  const ok = phrase.startsWith(txt)
  const onChange = (val: string) => {
    setTxt(val)
    const good = phrase.startsWith(val) ? val.length : 0
    const t = Date.now()
    if (t - last.current > 350) { last.current = t; void p.act({ type: 'progress', p: good / phrase.length }).catch(() => undefined) }
    if (val === phrase) void p.act({ type: 'done', text: val })
  }
  return (
    <div className="ar-center">
      {!started && <div className="ar-big">{toStart}</div>}
      {started && phrase && (
        <div className="ar-phrase">
          {phrase.split('').map((c, i) => <span key={i} className={i < txt.length && ok ? 'ok' : i < txt.length ? 'ko' : i === txt.length ? 'cur' : ''}>{c}</span>)}
        </div>
      )}
      {started && !finished && !spectator && p.s.phase === 'play' && (
        <input className={'ar-type' + (ok ? '' : ' err')} autoFocus value={txt} onChange={(e) => onChange(e.target.value)} onPaste={(e) => e.preventDefault()} placeholder="Tape ici" spellCheck={false} autoComplete="off" autoCapitalize="off" />
      )}
      {finished && <div className="ar-note">Terminé : {st.done[p.me].wpm} mots/min</div>}
      <div className="ar-bars">
        {p.s.players.filter((x) => !x.left).map((x) => (
          <div key={x.id} className="ar-bar"><span>{x.name}</span><i style={{ width: `${Math.round(Math.max(st.progress[x.id] ?? 0, st.done[x.id] ? 1 : (live[x.id] ?? 0)) * 100)}%`, background: colorOf(p.s, x.id) }} /><em>{st.done[x.id] ? `${st.done[x.id].wpm} m/min` : ''}</em></div>
        ))}
      </div>
    </div>
  )
}

// ---------- Mastermind ----------
const MM = ['#f23f43', '#f0b232', '#23a55a', '#00b0f4', '#d946ef', '#e8e8ec']
const MM_NAME = ['A', 'B', 'C', 'D', 'E', 'F']
export function MastermindGame(p: GameProps) {
  const st = p.s.st as { guesses: { u: string; code: number[]; exact: number; part: number }[]; max: number; secret: number[] | null }
  const [code, setCode] = useState<number[]>([])
  const spectator = !p.s.players.some((x) => x.id === p.me)
  const peg = (c: number, k?: number) => <i key={k} className="ar-peg" style={{ background: MM[c] }}>{MM_NAME[c]}</i>
  return (
    <div className="ar-center">
      <div className="ar-note">{st.guesses.length} / {st.max} essais utilisés. Pastille noire : bonne couleur au bon endroit. Blanche : bonne couleur, mauvaise place.</div>
      <div className="ar-mm">
        {st.guesses.map((g, i) => (
          <div key={i} className="ar-mm-row"><b style={{ color: colorOf(p.s, g.u) }}>{nameOf(p.s, g.u)}</b>{g.code.map((c, k) => peg(c, k))}<span className="ar-pins">{Array.from({ length: g.exact }, (_, k) => <u key={'e' + k} className="e" />)}{Array.from({ length: g.part }, (_, k) => <u key={'p' + k} className="p" />)}</span></div>
        ))}
      </div>
      {st.secret && <div className="ar-mm-row"><b>Code</b>{st.secret.map((c, k) => peg(c, k))}</div>}
      {p.s.phase === 'play' && !spectator && (
        <>
          <div className="ar-mm-row">{[0, 1, 2, 3].map((k) => (code[k] !== undefined ? <button key={k} className="ar-peg-btn" onClick={() => setCode(code.slice(0, k))}>{peg(code[k])}</button> : <i key={k} className="ar-peg empty" />))}</div>
          <div className="ar-row">{MM.map((c, k) => <button key={k} className="ar-peg-btn" disabled={code.length >= 4} onClick={() => setCode([...code, k])}>{peg(k)}</button>)}</div>
          <div className="ar-row"><button className="ghost" disabled={!code.length} onClick={() => setCode(code.slice(0, -1))}>Effacer</button><button disabled={code.length !== 4} onClick={() => { void p.act({ type: 'guess', code }); setCode([]) }}>Proposer</button></div>
        </>
      )}
    </div>
  )
}

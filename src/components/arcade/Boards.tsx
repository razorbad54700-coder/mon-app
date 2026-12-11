import { useMemo, useState } from 'react'
import { colorOf, type GameProps } from '../../lib/arcade'

const myIndex = (p: GameProps) => p.s.players.findIndex((x) => x.id === p.me)
const myTurn = (p: GameProps, turn: number) => p.s.phase === 'play' && p.s.players[turn]?.id === p.me

function Turn({ p, turn }: { p: GameProps; turn: number }) {
  if (p.s.phase !== 'play') return null
  const cur = p.s.players[turn]
  return (
    <div className="ar-turn">
      <span className="ar-dot" style={{ background: colorOf(p.s, cur?.id ?? '') }} />
      {cur?.id === p.me ? 'À toi de jouer' : `Tour de ${cur?.name ?? '…'}`}
    </div>
  )
}

// ---------- Morpion, Puissance 4, Gomoku ----------
export function AlignGame(p: GameProps) {
  const st = p.s.st as { w: number; h: number; grav: boolean; board: number[]; turn: number; last: [number, number] | null }
  const mine = myTurn(p, st.turn)
  const [hoverCol, setHoverCol] = useState(-1)
  const cells: JSX.Element[] = []
  for (let y = 0; y < st.h; y++) {
    for (let x = 0; x < st.w; x++) {
      const v = st.board[y * st.w + x]
      const last = st.last && st.last[0] === x && st.last[1] === y
      const col = v ? colorOf(p.s, p.s.players[v - 1]?.id ?? '') : undefined
      cells.push(
        <button
          key={x + ',' + y}
          className={'ar-cell' + (st.grav ? ' disc' : '') + (last ? ' last' : '') + (st.grav && hoverCol === x && mine ? ' hov' : '') + (st.w > 9 ? ' tiny' : '')}
          disabled={!mine || (!st.grav && v !== 0)}
          onMouseEnter={() => setHoverCol(x)}
          onMouseLeave={() => setHoverCol(-1)}
          onClick={() => void p.act({ type: 'play', x, y })}
          aria-label={`Colonne ${x + 1}, ligne ${y + 1}`}
        >
          {v ? <i className={'ar-piece' + (st.grav ? '' : ' mark')} style={{ background: st.grav ? col : 'transparent', color: col }}>{!st.grav && (v === 1 ? '×' : '○')}</i> : null}
        </button>,
      )
    }
  }
  return (
    <div className="ar-center">
      <Turn p={p} turn={st.turn} />
      <div className={'ar-board align' + (st.grav ? ' grav' : '')} style={{ gridTemplateColumns: `repeat(${st.w}, 1fr)`, aspectRatio: `${st.w} / ${st.h}`, maxWidth: Math.min(640, st.w * 64) }}>{cells}</div>
    </div>
  )
}

// ---------- Othello ----------
export function OthelloGame(p: GameProps) {
  const st = p.s.st as { board: number[]; turn: number; last: [number, number] | null; moves: [number, number][] }
  const mine = myTurn(p, st.turn)
  const n1 = st.board.filter((v) => v === 1).length, n2 = st.board.filter((v) => v === 2).length
  const can = useMemo(() => new Set(st.moves.map(([x, y]) => y * 8 + x)), [st.moves])
  return (
    <div className="ar-center">
      <Turn p={p} turn={st.turn} />
      <div className="ar-score2"><b style={{ color: colorOf(p.s, p.s.players[0]?.id ?? '') }}>{p.s.players[0]?.name} {n1}</b><b style={{ color: colorOf(p.s, p.s.players[1]?.id ?? '') }}>{n2} {p.s.players[1]?.name}</b></div>
      <div className="ar-board oth" style={{ gridTemplateColumns: 'repeat(8, 1fr)', aspectRatio: '1', maxWidth: 520 }}>
        {st.board.map((v, i) => (
          <button key={i} className={'ar-cell' + (st.last && st.last[1] * 8 + st.last[0] === i ? ' last' : '') + (mine && can.has(i) ? ' hint' : '')} disabled={!mine || !can.has(i)} onClick={() => void p.act({ type: 'play', x: i % 8, y: Math.floor(i / 8) })}>
            {v ? <i className="ar-piece" style={{ background: v === 1 ? '#f5f5f5' : '#15171c', boxShadow: v === 1 ? 'inset 0 -3px 0 #c9ccd1' : 'inset 0 -3px 0 #000' }} /> : null}
          </button>
        ))}
      </div>
    </div>
  )
}

// ---------- Dames ----------
type DMove = { from: [number, number]; to: [number, number]; cap?: [number, number] }
export function DamesGame(p: GameProps) {
  const st = p.s.st as { board: number[]; turn: number; chain: [number, number] | null; last: [[number, number], [number, number]] | null; moves: DMove[] }
  const mine = myTurn(p, st.turn)
  const [sel, setSel] = useState<[number, number] | null>(null)
  const from = st.chain ?? sel
  const targets = useMemo(() => (from ? st.moves.filter((m) => m.from[0] === from[0] && m.from[1] === from[1]) : []), [from, st.moves])
  const movable = useMemo(() => new Set(st.moves.map((m) => m.from[1] * 8 + m.from[0])), [st.moves])
  const flip = myIndex(p) === 1 // le deuxième joueur voit le plateau de son côté
  const order = [...Array(64).keys()]
  if (flip) order.reverse()
  const click = (i: number) => {
    const x = i % 8, y = Math.floor(i / 8)
    const t = targets.find((m) => m.to[0] === x && m.to[1] === y)
    if (t && from) { setSel(null); void p.act({ type: 'move', from: t.from, to: t.to }); return }
    if (!st.chain && movable.has(i)) setSel([x, y])
    else if (!st.chain) setSel(null)
  }
  return (
    <div className="ar-center">
      <Turn p={p} turn={st.turn} />
      {st.chain && mine && <div className="ar-note">Rafle : continue avec le même pion.</div>}
      <div className="ar-board dames" style={{ gridTemplateColumns: 'repeat(8, 1fr)', aspectRatio: '1', maxWidth: 520 }}>
        {order.map((i) => {
          const x = i % 8, y = Math.floor(i / 8), v = st.board[i], dark = (x + y) % 2 === 1
          const tgt = targets.some((m) => m.to[0] === x && m.to[1] === y)
          const isSel = from && from[0] === x && from[1] === y
          return (
            <button key={i} className={'ar-cell sq ' + (dark ? 'dk' : 'lt') + (tgt ? ' hint' : '') + (isSel ? ' sel' : '') + (st.last && ((st.last[1][0] === x && st.last[1][1] === y)) ? ' last' : '')} disabled={!mine || !dark || (!tgt && !movable.has(i))} onClick={() => click(i)}>
              {v ? <i className={'ar-piece' + (v > 2 ? ' king' : '')} style={{ background: (v === 1 || v === 3) ? '#f5f5f5' : '#d6403f', boxShadow: (v === 1 || v === 3) ? 'inset 0 -3px 0 #b8bcc4' : 'inset 0 -3px 0 #8f1f1e' }}>{v > 2 ? '♛' : ''}</i> : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ---------- Bataille navale ----------
type BStat = { turn: number; setup: boolean; ready: Record<string, boolean>; mine: number[] | null; myShots: Record<number, number>; theirShots: Record<number, number>; theirGrid?: number[] }
export function BatailleGame(p: GameProps) {
  const st = p.s.st as BStat
  const mine = myTurn(p, st.turn)
  const readyMe = st.ready[p.me]
  const spectator = myIndex(p) < 0
  return (
    <div className="ar-center">
      {st.setup ? (
        <div className="ar-note">{readyMe ? 'En attente de l’adversaire…' : 'Place ta flotte : relance autant que tu veux, puis valide.'}</div>
      ) : <Turn p={p} turn={st.turn} />}
      <div className="ar-navals">
        <div>
          <h4>Ta flotte</h4>
          <div className="ar-board naval" style={{ gridTemplateColumns: 'repeat(10, 1fr)', aspectRatio: '1' }}>
            {(st.mine ?? new Array(100).fill(0)).map((v, i) => (
              <div key={i} className={'ar-cell nv' + (v ? ' ship' : '') + (st.theirShots[i] !== undefined ? (st.theirShots[i] ? ' hit' : ' miss') : '')} />
            ))}
          </div>
          {st.setup && !spectator && !readyMe && (
            <div className="ar-row"><button className="ghost" onClick={() => void p.act({ type: 'reroll' })}>Nouvelle disposition</button><button onClick={() => void p.act({ type: 'ready' })}>Je suis prêt</button></div>
          )}
        </div>
        {!st.setup && (
          <div>
            <h4>Eaux ennemies</h4>
            <div className="ar-board naval" style={{ gridTemplateColumns: 'repeat(10, 1fr)', aspectRatio: '1' }}>
              {Array.from({ length: 100 }, (_, i) => {
                const sh = st.myShots[i]
                const rev = st.theirGrid?.[i]
                return <button key={i} className={'ar-cell nv' + (sh === 2 ? ' sunk' : sh === 1 ? ' hit' : sh === 0 ? ' miss' : rev ? ' ship dim' : '')} disabled={!mine || sh !== undefined} onClick={() => void p.act({ type: 'shoot', c: i })} />
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

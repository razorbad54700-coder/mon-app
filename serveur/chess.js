// MonApp — règles des échecs (coups légaux, roque, prise en passant, promotion, échec et mat, pat, nulles).
// Aucune dépendance. Plateau : tableau de 64 cases, 0 = a8 … 63 = h1. Blancs en MAJUSCULES, noirs en minuscules.
'use strict'
const START = 'rnbqkbnrpppppppp................................PPPPPPPPRNBQKBNR'.replace(/\./g, ' ')
const isW = (p) => p !== ' ' && p === p.toUpperCase()
const colorOf = (p) => (p === ' ' ? null : isW(p) ? 'w' : 'b')
const KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]
const KG = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
const DG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], OR = [[1, 0], [-1, 0], [0, 1], [0, -1]]

function newGame() {
  return { board: START.split(''), turn: 'w', castle: { K: true, Q: true, k: true, q: true }, ep: -1, half: 0, full: 1, history: [] }
}
const clone = (g) => ({ board: g.board.slice(), turn: g.turn, castle: { ...g.castle }, ep: g.ep, half: g.half, full: g.full, history: g.history })

function attacked(board, sq, by) { // la case sq est-elle attaquée par la couleur `by` ?
  const x = sq % 8, y = (sq / 8) | 0
  const P = by === 'w' ? 'P' : 'p', N = by === 'w' ? 'N' : 'n', B = by === 'w' ? 'B' : 'b', R = by === 'w' ? 'R' : 'r', Q = by === 'w' ? 'Q' : 'q', K = by === 'w' ? 'K' : 'k'
  const py = by === 'w' ? y + 1 : y - 1 // un pion blanc attaque vers le haut (y décroît) : il se trouve donc en dessous
  for (const dx of [-1, 1]) { const px = x + dx; if (px >= 0 && px < 8 && py >= 0 && py < 8 && board[py * 8 + px] === P) return true }
  for (const [dx, dy] of KN) { const nx = x + dx, ny = y + dy; if (nx >= 0 && nx < 8 && ny >= 0 && ny < 8 && board[ny * 8 + nx] === N) return true }
  for (const [dx, dy] of KG) { const nx = x + dx, ny = y + dy; if (nx >= 0 && nx < 8 && ny >= 0 && ny < 8 && board[ny * 8 + nx] === K) return true }
  for (const [dirs, a, b] of [[DG, B, Q], [OR, R, Q]]) {
    for (const [dx, dy] of dirs) {
      let nx = x + dx, ny = y + dy
      while (nx >= 0 && nx < 8 && ny >= 0 && ny < 8) {
        const p = board[ny * 8 + nx]
        if (p !== ' ') { if (p === a || p === b) return true; break }
        nx += dx; ny += dy
      }
    }
  }
  return false
}
const kingSq = (board, c) => board.indexOf(c === 'w' ? 'K' : 'k')
const inCheck = (g, c = g.turn) => attacked(g.board, kingSq(g.board, c), c === 'w' ? 'b' : 'w')

function pseudo(g) {
  const out = [], b = g.board, c = g.turn, us = (p) => colorOf(p) === c, them = (p) => p !== ' ' && colorOf(p) !== c
  for (let sq = 0; sq < 64; sq++) {
    const p = b[sq]
    if (!us(p)) continue
    const x = sq % 8, y = (sq / 8) | 0, t = p.toLowerCase()
    const add = (to, extra) => out.push({ from: sq, to, ...extra })
    if (t === 'p') {
      const dir = c === 'w' ? -1 : 1, start = c === 'w' ? 6 : 1, last = c === 'w' ? 0 : 7
      const push = (to, extra) => { if (((to / 8) | 0) === last) for (const pr of ['q', 'r', 'b', 'n']) add(to, { ...extra, promo: pr }); else add(to, extra) }
      const f1 = sq + dir * 8
      if (f1 >= 0 && f1 < 64 && b[f1] === ' ') {
        push(f1)
        if (y === start && b[sq + dir * 16] === ' ') add(sq + dir * 16, { dbl: true })
      }
      for (const dx of [-1, 1]) {
        const nx = x + dx; if (nx < 0 || nx > 7) continue
        const to = sq + dir * 8 + dx
        if (to < 0 || to > 63) continue
        if (them(b[to])) push(to, { cap: true })
        else if (to === g.ep) add(to, { ep: true, cap: true })
      }
    } else if (t === 'n' || t === 'k') {
      for (const [dx, dy] of t === 'n' ? KN : KG) {
        const nx = x + dx, ny = y + dy
        if (nx < 0 || nx > 7 || ny < 0 || ny > 7) continue
        const to = ny * 8 + nx
        if (!us(b[to])) add(to, b[to] !== ' ' ? { cap: true } : undefined)
      }
      if (t === 'k') {
        const row = c === 'w' ? 7 : 0, opp = c === 'w' ? 'b' : 'w'
        if (sq === row * 8 + 4 && !attacked(b, sq, opp)) {
          if (g.castle[c === 'w' ? 'K' : 'k'] && b[row * 8 + 5] === ' ' && b[row * 8 + 6] === ' ' && b[row * 8 + 7] === (c === 'w' ? 'R' : 'r') && !attacked(b, row * 8 + 5, opp) && !attacked(b, row * 8 + 6, opp)) add(row * 8 + 6, { castle: 'k' })
          if (g.castle[c === 'w' ? 'Q' : 'q'] && b[row * 8 + 3] === ' ' && b[row * 8 + 2] === ' ' && b[row * 8 + 1] === ' ' && b[row * 8] === (c === 'w' ? 'R' : 'r') && !attacked(b, row * 8 + 3, opp) && !attacked(b, row * 8 + 2, opp)) add(row * 8 + 2, { castle: 'q' })
        }
      }
    } else {
      for (const [dx, dy] of t === 'b' ? DG : t === 'r' ? OR : [...DG, ...OR]) {
        let nx = x + dx, ny = y + dy
        while (nx >= 0 && nx < 8 && ny >= 0 && ny < 8) {
          const to = ny * 8 + nx
          if (us(b[to])) break
          add(to, b[to] !== ' ' ? { cap: true } : undefined)
          if (b[to] !== ' ') break
          nx += dx; ny += dy
        }
      }
    }
  }
  return out
}

function apply(g, m) { // renvoie la position après le coup (sans vérifier la légalité)
  const n = clone(g), b = n.board, p = b[m.from], c = g.turn
  b[m.from] = ' '
  if (m.ep) b[m.to + (c === 'w' ? 8 : -8)] = ' '
  b[m.to] = m.promo ? (c === 'w' ? m.promo.toUpperCase() : m.promo) : p
  if (m.castle) { const row = c === 'w' ? 7 : 0; if (m.castle === 'k') { b[row * 8 + 5] = b[row * 8 + 7]; b[row * 8 + 7] = ' ' } else { b[row * 8 + 3] = b[row * 8]; b[row * 8] = ' ' } }
  n.ep = m.dbl ? (m.from + m.to) / 2 : -1
  if (p === 'K') { n.castle.K = false; n.castle.Q = false } else if (p === 'k') { n.castle.k = false; n.castle.q = false }
  for (const [sq, k] of [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']]) if (m.from === sq || m.to === sq) n.castle[k] = false
  n.half = p.toLowerCase() === 'p' || m.cap ? 0 : g.half + 1
  if (c === 'b') n.full++
  n.turn = c === 'w' ? 'b' : 'w'
  return n
}
function legal(g) {
  const c = g.turn
  return pseudo(g).filter((m) => !inCheck(apply(g, m), c))
}
function insufficient(b) {
  const pcs = b.filter((p) => p !== ' ' && p.toLowerCase() !== 'k')
  if (!pcs.length) return true
  if (pcs.length === 1 && 'nb'.includes(pcs[0].toLowerCase())) return true
  if (pcs.every((p) => p.toLowerCase() === 'b')) { // fous tous sur la même couleur de case
    const cols = new Set(); b.forEach((p, i) => { if (p.toLowerCase() === 'b') cols.add(((i % 8) + ((i / 8) | 0)) % 2) })
    return cols.size === 1
  }
  return false
}
const key = (g) => g.board.join('') + g.turn + (g.castle.K ? 'K' : '') + (g.castle.Q ? 'Q' : '') + (g.castle.k ? 'k' : '') + (g.castle.q ? 'q' : '') + (g.ep >= 0 && pseudo(g).some((m) => m.ep) ? g.ep : '-')
// état de la partie : 'play' | 'mate' (le camp au trait est mat) | 'stalemate' | 'draw50' | 'insufficient' | 'repetition'
function status(g, moves) {
  const ms = moves || legal(g)
  if (!ms.length) return inCheck(g) ? 'mate' : 'stalemate'
  if (insufficient(g.board)) return 'insufficient'
  if (g.half >= 100) return 'draw50'
  if (g.history && g.history.filter((k) => k === key(g)).length >= 3) return 'repetition'
  return 'play'
}
function play(g, m) { // coup validé : renvoie la nouvelle position, historique mis à jour
  const n = apply(g, m)
  n.history = [...(g.history || []), key(g)]
  n.history.push(key(n))
  n.history = n.history.filter((_, i, a) => i >= a.length - 200)
  return n
}
function perft(g, d) {
  if (d === 0) return 1
  const ms = legal(g)
  if (d === 1) return ms.length
  let t = 0
  for (const m of ms) t += perft(apply(g, m), d - 1)
  return t
}
function fromFen(fen) {
  const [pos, turn, cas, ep] = fen.split(' ')
  const board = []
  for (const ch of pos) { if (ch === '/') continue; if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) board.push(' '); else board.push(ch) }
  return { board, turn, castle: { K: cas.includes('K'), Q: cas.includes('Q'), k: cas.includes('k'), q: cas.includes('q') }, ep: ep === '-' ? -1 : (8 - +ep[1]) * 8 + (ep.charCodeAt(0) - 97), half: 0, full: 1, history: [] }
}
module.exports = { newGame, legal, apply, play, status, inCheck, perft, fromFen, colorOf, key }

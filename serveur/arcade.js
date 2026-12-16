// MonApp — salle de jeux (v0.15) : parties en direct dans un salon (vocal ou texte).
// Une partie par salon. Les règles sont calculées ici (le client ne fait qu'afficher), sauf les jeux d'arcade
// « solo » (canvas) : chaque joueur joue sur son écran avec la même graine, le serveur garde les scores.
// Aucune dépendance. Ce fichier doit être dans le même dossier que server.js.
'use strict'
const crypto = require('crypto')
const D = require('./arcade-data.js')

const rnd = (n) => crypto.randomInt(n)
const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = rnd(i + 1); [r[i], r[j]] = [r[j], r[i]] } return r }
const pick = (a) => a[rnd(a.length)]
const sample = (a, n) => shuffle(a).slice(0, n)
const plain = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim()
const flag = (code) => String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65))
const gerr = (m) => { const e = new Error(m); e.game = true; return e }

// ---------------------------------------------------------------- utilitaires de tour
const alive = (s) => s.players.filter((p) => !p.left)
const idxOf = (s, uid) => s.players.findIndex((p) => p.id === uid)
function nextTurn(s, from) {
  const n = s.players.length
  for (let k = 1; k <= n; k++) { const i = (from + k) % n; if (!s.players[i].left) return i }
  return from
}
function mustTurn(s, uid) {
  if (s.phase !== 'play') throw gerr('La partie n’est pas en cours.')
  const i = idxOf(s, uid)
  if (i < 0 || s.players[i].left) throw gerr('Tu ne joues pas cette partie.')
  if (s.st.turn !== i) throw gerr('Ce n’est pas ton tour.')
  return i
}
function finish(s, winnerIds, msg) {
  s.phase = 'over'
  s.winners = winnerIds || []
  s.msg = msg || ''
}
function rankByScore(s, msg) {
  const list = alive(s)
  const top = Math.max(...list.map((p) => s.scores[p.id] || 0))
  finish(s, list.filter((p) => (s.scores[p.id] || 0) === top && list.length > 0).map((p) => p.id), msg || '')
}

// ---------------------------------------------------------------- 1. alignements (morpion, puissance 4, gomoku…)
const ALIGN = {
  morpion: { name: 'Morpion', w: 3, h: 3, win: 3, grav: false },
  morpion5: { name: 'Morpion 5×5 (4 alignés)', w: 5, h: 5, win: 4, grav: false },
  morpion7: { name: 'Morpion 7×7 (5 alignés)', w: 7, h: 7, win: 5, grav: false },
  gomoku: { name: 'Gomoku 15×15', w: 15, h: 15, win: 5, grav: false },
  p4: { name: 'Puissance 4', w: 7, h: 6, win: 4, grav: true },
  p5: { name: 'Puissance 5', w: 9, h: 7, win: 5, grav: true },
  p4mini: { name: 'Puissance 3 (mini)', w: 5, h: 4, win: 3, grav: true },
  p4xl: { name: 'Puissance 4 géant', w: 10, h: 8, win: 4, grav: true },
}
function alignWin(b, w, h, win, x, y) {
  const v = b[y * w + x]
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    let n = 1
    for (const sg of [1, -1]) {
      let cx = x + dx * sg, cy = y + dy * sg
      while (cx >= 0 && cy >= 0 && cx < w && cy < h && b[cy * w + cx] === v) { n++; cx += dx * sg; cy += dy * sg }
    }
    if (n >= win) return true
  }
  return false
}
const alignGame = {
  min: 2, max: 2,
  init(s, o) {
    const c = ALIGN[s.variant] || ALIGN.morpion
    s.st = { w: c.w, h: c.h, win: c.win, grav: c.grav, board: new Array(c.w * c.h).fill(0), turn: 0, last: null }
  },
  act(s, uid, a) {
    if (a.type !== 'play') return
    const i = mustTurn(s, uid), st = s.st
    let x = Number(a.x), y = Number(a.y)
    if (!Number.isInteger(x) || x < 0 || x >= st.w) throw gerr('Case invalide.')
    if (st.grav) {
      y = -1
      for (let r = st.h - 1; r >= 0; r--) if (!st.board[r * st.w + x]) { y = r; break }
      if (y < 0) throw gerr('Cette colonne est pleine.')
    } else if (!Number.isInteger(y) || y < 0 || y >= st.h || st.board[y * st.w + x]) throw gerr('Case occupée.')
    st.board[y * st.w + x] = i + 1
    st.last = [x, y]
    if (alignWin(st.board, st.w, st.h, st.win, x, y)) { s.scores[uid] = (s.scores[uid] || 0) + 1; return finish(s, [uid], 'Aligné !') }
    if (st.board.every((v) => v)) return finish(s, [], 'Égalité.')
    st.turn = nextTurn(s, i)
  },
  view: (s) => s.st,
}

// ---------------------------------------------------------------- 2. Othello
const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
function flips(b, x, y, me) {
  if (b[y * 8 + x]) return []
  const out = []
  for (const [dx, dy] of DIRS8) {
    const line = []
    let cx = x + dx, cy = y + dy
    while (cx >= 0 && cy >= 0 && cx < 8 && cy < 8 && b[cy * 8 + cx] && b[cy * 8 + cx] !== me) { line.push(cy * 8 + cx); cx += dx; cy += dy }
    if (line.length && cx >= 0 && cy >= 0 && cx < 8 && cy < 8 && b[cy * 8 + cx] === me) out.push(...line)
  }
  return out
}
const othMoves = (b, me) => { const m = []; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (flips(b, x, y, me).length) m.push([x, y]); return m }
const othello = {
  min: 2, max: 2,
  init(s) { const b = new Array(64).fill(0); b[27] = 2; b[28] = 1; b[35] = 1; b[36] = 2; s.st = { board: b, turn: 0, last: null } },
  act(s, uid, a) {
    if (a.type !== 'play') return
    const i = mustTurn(s, uid), st = s.st, me = i + 1, x = Number(a.x), y = Number(a.y)
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x > 7 || y > 7) throw gerr('Case invalide.')
    const f = flips(st.board, x, y, me)
    if (!f.length) throw gerr('Coup impossible : il faut encadrer des pions adverses.')
    st.board[y * 8 + x] = me
    for (const k of f) st.board[k] = me
    st.last = [x, y]
    const other = 3 - me
    if (othMoves(st.board, other).length) st.turn = i === 0 ? 1 : 0
    else if (!othMoves(st.board, me).length) {
      const n1 = st.board.filter((v) => v === 1).length, n2 = st.board.filter((v) => v === 2).length
      s.scores[s.players[0].id] = n1; s.scores[s.players[1].id] = n2
      return finish(s, n1 === n2 ? [] : [s.players[n1 > n2 ? 0 : 1].id], `${n1} à ${n2}`)
    } else s.msg = 'L’adversaire passe son tour.'
  },
  view: (s, uid) => ({ ...s.st, moves: s.phase === 'play' && s.players[s.st.turn] && s.players[s.st.turn].id === uid ? othMoves(s.st.board, s.st.turn + 1) : [] }),
}

// ---------------------------------------------------------------- 3. Dames (règles anglaises, prise obligatoire)
function dInit() {
  const b = new Array(64).fill(0)
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2 === 1) { if (y < 3) b[y * 8 + x] = 2; else if (y > 4) b[y * 8 + x] = 1 }
  return b
}
const dOwner = (v) => (v === 0 ? 0 : v <= 2 ? v : v - 2) // 1,2 pions ; 3,4 dames
const dKing = (v) => v > 2
function dMovesFor(b, x, y, jumpsOnly) {
  const v = b[y * 8 + x], me = dOwner(v), out = []
  const dirs = dKing(v) ? [[1, 1], [-1, 1], [1, -1], [-1, -1]] : me === 1 ? [[1, -1], [-1, -1]] : [[1, 1], [-1, 1]]
  for (const [dx, dy] of dirs) {
    const nx = x + dx, ny = y + dy
    if (nx < 0 || ny < 0 || nx > 7 || ny > 7) continue
    const t = b[ny * 8 + nx]
    if (!t) { if (!jumpsOnly) out.push({ to: [nx, ny] }) }
    else if (dOwner(t) !== me) {
      const jx = nx + dx, jy = ny + dy
      if (jx >= 0 && jy >= 0 && jx < 8 && jy < 8 && !b[jy * 8 + jx]) out.push({ to: [jx, jy], cap: [nx, ny] })
    }
  }
  return out
}
function dAll(b, me, from) {
  const res = []
  const cells = from ? [from] : []
  if (!from) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (dOwner(b[y * 8 + x]) === me) cells.push([x, y])
  let hasJump = false
  for (const [x, y] of cells) for (const m of dMovesFor(b, x, y, false)) { if (m.cap) hasJump = true; res.push({ from: [x, y], ...m }) }
  return hasJump ? res.filter((m) => m.cap) : (from ? res.filter((m) => m.cap) : res)
}
const dames = {
  min: 2, max: 2,
  init(s) { s.st = { board: dInit(), turn: 0, chain: null, last: null } },
  act(s, uid, a) {
    if (a.type !== 'move') return
    const i = mustTurn(s, uid), st = s.st, me = i + 1
    const f = Array.isArray(a.from) ? a.from.map(Number) : [], t = Array.isArray(a.to) ? a.to.map(Number) : []
    const legal = dAll(st.board, me, st.chain)
    const m = legal.find((l) => l.from[0] === f[0] && l.from[1] === f[1] && l.to[0] === t[0] && l.to[1] === t[1])
    if (!m) throw gerr(legal.some((l) => l.cap) ? 'Prise obligatoire.' : 'Coup impossible.')
    const v = st.board[f[1] * 8 + f[0]]
    st.board[f[1] * 8 + f[0]] = 0
    if (m.cap) st.board[m.cap[1] * 8 + m.cap[0]] = 0
    let nv = v
    const promo = !dKing(v) && ((me === 1 && m.to[1] === 0) || (me === 2 && m.to[1] === 7))
    if (promo) nv = v + 2
    st.board[m.to[1] * 8 + m.to[0]] = nv
    st.last = [m.from, m.to]
    st.chain = null
    if (m.cap && !promo && dAll(st.board, me, m.to).length) { st.chain = m.to; return }
    const other = 3 - me
    st.turn = i === 0 ? 1 : 0
    if (!dAll(st.board, other).length) {
      s.scores[uid] = (s.scores[uid] || 0) + 1
      return finish(s, [uid], 'Plus aucun coup possible pour l’adversaire.')
    }
  },
  view: (s, uid) => ({ ...s.st, moves: s.phase === 'play' && s.players[s.st.turn] && s.players[s.st.turn].id === uid ? dAll(s.st.board, s.st.turn + 1, s.st.chain) : [] }),
}

// ---------------------------------------------------------------- 4. Bataille navale
const SHIPS = [5, 4, 3, 3, 2]
function placeShips() {
  const grid = new Array(100).fill(0), ships = []
  for (const len of SHIPS) {
    for (let tries = 0; tries < 500; tries++) {
      const hor = rnd(2) === 0, x = rnd(hor ? 10 - len + 1 : 10), y = rnd(hor ? 10 : 10 - len + 1)
      const cells = []
      for (let k = 0; k < len; k++) cells.push((y + (hor ? 0 : k)) * 10 + x + (hor ? k : 0))
      if (cells.some((c) => grid[c])) continue
      const id = ships.length + 1
      cells.forEach((c) => { grid[c] = id })
      ships.push({ id, cells, hits: 0 })
      break
    }
  }
  return { grid, ships }
}
const bataille = {
  min: 2, max: 2,
  init(s) { s.st = { turn: 0, setup: true, ready: {}, fleets: {}, shots: {} }; for (const p of s.players) { s.st.fleets[p.id] = placeShips(); s.st.shots[p.id] = {} } },
  act(s, uid, a) {
    const st = s.st
    if (st.setup) {
      if (a.type === 'reroll' && !st.ready[uid]) st.fleets[uid] = placeShips()
      else if (a.type === 'ready') { st.ready[uid] = true; if (s.players.every((p) => st.ready[p.id])) { st.setup = false; s.msg = '' } }
      return
    }
    if (a.type !== 'shoot') return
    const i = mustTurn(s, uid), foe = s.players[i === 0 ? 1 : 0].id
    const c = Number(a.c)
    if (!Number.isInteger(c) || c < 0 || c > 99) throw gerr('Case invalide.')
    if (st.shots[uid][c] !== undefined) throw gerr('Tu as déjà tiré ici.')
    const fl = st.fleets[foe], id = fl.grid[c]
    if (!id) { st.shots[uid][c] = 0; st.turn = i === 0 ? 1 : 0; return }
    st.shots[uid][c] = 1
    const ship = fl.ships.find((x) => x.id === id)
    ship.hits++
    if (ship.hits === ship.cells.length) {
      for (const k of ship.cells) st.shots[uid][k] = 2
      s.msg = 'Coulé !'
      if (fl.ships.every((x) => x.hits === x.cells.length)) { s.scores[uid] = (s.scores[uid] || 0) + 1; finish(s, [uid], 'Flotte ennemie détruite.') }
    } else s.msg = 'Touché !'
  },
  view(s, uid) {
    const st = s.st, foe = (s.players.find((p) => p.id !== uid) || {}).id
    const o = { turn: st.turn, setup: st.setup, ready: st.ready, mine: st.fleets[uid] ? st.fleets[uid].grid : null, myShots: st.shots[uid] || {}, theirShots: foe ? st.shots[foe] || {} : {} }
    if (s.phase === 'over' && foe && st.fleets[foe]) o.theirGrid = st.fleets[foe].grid
    return o
  },
}

// ---------------------------------------------------------------- 5. Quiz et jeux de manche (questions, réponses écrites)
const CAT_KEYS = Object.keys(D.CULTURE)
function choiceRound(q, right, wrong, extra) {
  const choices = shuffle([right, ...wrong])
  return { q, kind: 'choice', choices, a: choices.indexOf(right), ...(extra || {}) }
}
function scramble(w) {
  let r = w
  for (let k = 0; k < 20 && r === w; k++) r = shuffle(w.split('')).join('')
  return r
}
function mathRound(level) {
  let q, a
  const r = (lo, hi) => lo + rnd(hi - lo + 1)
  if (level === 'facile') { const x = r(2, 50), y = r(2, 40); if (rnd(2)) { q = `${x} + ${y}`; a = x + y } else { const big = Math.max(x, y), sm = Math.min(x, y); q = `${big} − ${sm}`; a = big - sm } }
  else if (level === 'moyen') { const k = rnd(3); if (k === 0) { const x = r(3, 12), y = r(3, 12); q = `${x} × ${y}`; a = x * y } else if (k === 1) { const x = r(50, 300), y = r(30, 200); q = `${x} + ${y}`; a = x + y } else { const y = r(3, 12), z = r(3, 12); q = `${y * z} ÷ ${y}`; a = z } }
  else { const k = rnd(3); if (k === 0) { const x = r(11, 29), y = r(3, 9); q = `${x} × ${y}`; a = x * y } else if (k === 1) { const x = r(2, 15), y = r(2, 15), z = r(2, 9); q = `(${x} + ${y}) × ${z}`; a = (x + y) * z } else { const x = r(100, 900), y = r(100, 900), z = r(10, 90); q = `${x} + ${y} − ${z}`; a = x + y - z } }
  return { q: `Combien font ${q} ?`, kind: 'text', accepted: [String(a)], answer: String(a), limit: level === 'facile' ? 15 : 25 }
}
function buildQuiz(variant) {
  const [kind, arg] = variant.split(':')
  const out = []
  if (kind === 'culture') {
    const cats = arg && D.CULTURE[arg] ? [arg] : null
    const pool = cats ? D.CULTURE[arg].map((x) => [x, arg]) : CAT_KEYS.flatMap((c) => D.CULTURE[c].map((x) => [x, c]))
    for (const [x, cat] of cats ? shuffle(pool) : sample(pool, 12)) out.push(choiceRound(x[0], x[1], x.slice(2), { cat, limit: 15 }))
    return out
  }
  if (kind === 'vf') return sample(D.VRAI_FAUX, 12).map(([q, v]) => ({ q, kind: 'choice', choices: ['Vrai', 'Faux'], a: v ? 0 : 1, limit: 10 }))
  if (kind === 'emoji') return sample(D.EMOJIS, 12).map((x) => choiceRound('Que représente cet emoji ?', x[1], x.slice(2), { big: x[0], limit: 12 }))
  if (kind === 'capitales' || kind === 'capitales2' || kind === 'drapeaux' || kind === 'regions') {
    for (const p of sample(D.PAYS, 12)) {
      const others = shuffle(D.PAYS.filter((x) => x[0] !== p[0]))
      if (kind === 'capitales') out.push(choiceRound(`Quelle est la capitale de : ${p[1]} ?`, p[2], others.slice(0, 3).map((x) => x[2]), { limit: 15 }))
      else if (kind === 'capitales2') out.push(choiceRound(`${p[2]} est la capitale de quel pays ?`, p[1], others.slice(0, 3).map((x) => x[1]), { limit: 15 }))
      else if (kind === 'drapeaux') out.push(choiceRound('À quel pays appartient ce drapeau ?', p[1], others.slice(0, 3).map((x) => x[1]), { big: flag(p[0]), limit: 12 }))
      else { const regs = ['Europe', 'Afrique', 'Asie', 'Amériques', 'Océanie']; out.push({ q: `Dans quelle région du monde se trouve : ${p[1]} ?`, kind: 'choice', choices: regs, a: regs.indexOf(p[3]), limit: 12 }) }
    }
    return out
  }
  if (kind === 'calcul') { for (let i = 0; i < 12; i++) out.push(mathRound(arg || 'moyen')); return out }
  if (kind === 'anagramme') {
    for (const w of sample(D.ANAGRAMMES[arg] || D.ANAGRAMMES.moyen, 10)) out.push({ q: 'Retrouve le mot caché', big: scramble(w), kind: 'text', accepted: [w.toLowerCase()], answer: w, limit: 30 })
    return out
  }
  return out
}
const QUIZ_VARIANTS = [
  ...CAT_KEYS.map((c) => ({ id: 'culture:' + c, name: c })), { id: 'culture:mix', name: 'Culture mélangée' },
  { id: 'vf', name: 'Vrai ou faux' }, { id: 'emoji', name: 'Devine l’emoji' },
  { id: 'capitales', name: 'Pays → capitale' }, { id: 'capitales2', name: 'Capitale → pays' }, { id: 'drapeaux', name: 'Drapeaux' }, { id: 'regions', name: 'Régions du monde' },
  { id: 'calcul:facile', name: 'Calcul mental (facile)' }, { id: 'calcul:moyen', name: 'Calcul mental (moyen)' }, { id: 'calcul:difficile', name: 'Calcul mental (difficile)' },
  { id: 'anagramme:facile', name: 'Anagrammes (faciles)' }, { id: 'anagramme:moyen', name: 'Anagrammes (moyens)' }, { id: 'anagramme:difficile', name: 'Anagrammes (difficiles)' },
]
function quizStart(s, now) {
  const r = s.st.rounds[s.st.i]
  s.st.answers = {}
  s.st.reveal = false
  s.st.t0 = now
  s.st.deadline = now + r.limit * 1000
}
function quizReveal(s, now) {
  const st = s.st
  st.reveal = true
  st.next = now + 3500
}
const quiz = {
  min: 1, max: 12,
  init(s, o, now) {
    const rounds = buildQuiz(s.variant)
    if (!rounds.length) throw gerr('Jeu inconnu.')
    s.st = { rounds, i: 0, answers: {}, reveal: false, deadline: 0, t0: 0, next: 0 }
    quizStart(s, now)
  },
  act(s, uid, a, now) {
    if (a.type !== 'answer' || s.phase !== 'play') return
    const st = s.st, r = st.rounds[st.i]
    if (st.reveal || now > st.deadline + 300) return
    const p = s.players.find((x) => x.id === uid)
    if (!p || p.left) throw gerr('Tu ne joues pas cette partie.')
    const cur = st.answers[uid]
    if (cur && cur.ok) return
    let ok
    if (r.kind === 'choice') {
      if (cur) throw gerr('Tu as déjà répondu.')
      const v = Number(a.v)
      if (!Number.isInteger(v) || v < 0 || v >= r.choices.length) throw gerr('Réponse invalide.')
      ok = v === r.a
      st.answers[uid] = { v, ok, t: now }
    } else {
      const v = plain(String(a.v || '')).replace(/ /g, '')
      if (!v) return
      ok = r.accepted.some((x) => plain(x).replace(/ /g, '') === v)
      st.answers[uid] = { v: ok ? String(a.v).slice(0, 40) : '…', ok, t: now, tries: ((cur && cur.tries) || 0) + 1 }
    }
    if (ok) {
      const frac = Math.max(0, (st.deadline - now) / (r.limit * 1000))
      const firstBonus = r.kind === 'text' && !Object.values(st.answers).some((x) => x !== st.answers[uid] && x.ok) ? 50 : 0
      const pts = 100 + Math.round(100 * frac) + firstBonus
      st.answers[uid].pts = pts
      s.scores[uid] = (s.scores[uid] || 0) + pts
    }
    const live = alive(s)
    const done = live.every((x) => st.answers[x.id] && (r.kind === 'choice' || st.answers[x.id].ok))
    if (done) quizReveal(s, now)
  },
  tick(s, now) {
    const st = s.st
    if (s.phase !== 'play') return false
    if (!st.reveal && now > st.deadline) { quizReveal(s, now); return true }
    if (st.reveal && now > st.next) {
      st.i++
      if (st.i >= st.rounds.length) { rankByScore(s, 'Fin de la partie !'); return true }
      quizStart(s, now)
      return true
    }
    return false
  },
  view(s, uid) {
    const st = s.st, r = st.rounds[st.i] || st.rounds[st.rounds.length - 1]
    const rv = { i: st.i, n: st.rounds.length, q: r.q, big: r.big || '', kind: r.kind, choices: r.choices || null, deadline: st.deadline, limit: r.limit, reveal: st.reveal, cat: r.cat || '' }
    rv.answered = Object.fromEntries(Object.entries(st.answers).map(([k, v]) => [k, v.ok ? 1 : 0]))
    rv.mine = st.answers[uid] ? { v: st.answers[uid].v, ok: st.answers[uid].ok, pts: st.answers[uid].pts || 0 } : null
    if (st.reveal || s.phase === 'over') {
      rv.correct = r.kind === 'choice' ? r.a : r.answer
      rv.results = Object.fromEntries(Object.entries(st.answers).map(([k, v]) => [k, { ok: v.ok, v: r.kind === 'choice' ? v.v : v.ok ? 1 : 0, pts: v.pts || 0 }]))
    }
    return rv
  },
}

// ---------------------------------------------------------------- 6. Pendu (coopératif, chacun son tour)
const pendu = {
  min: 1, max: 8,
  init(s) {
    const th = D.PENDU[s.variant] ? s.variant : pick(Object.keys(D.PENDU))
    s.st = { theme: th, word: pick(D.PENDU[th]), guessed: [], wrong: 0, turn: 0, max: 7 }
  },
  act(s, uid, a) {
    if (a.type !== 'letter') return
    const i = mustTurn(s, uid), st = s.st
    const l = String(a.letter || '').toUpperCase()
    if (!/^[A-Z]$/.test(l)) throw gerr('Choisis une lettre.')
    if (st.guessed.includes(l)) throw gerr('Lettre déjà jouée.')
    st.guessed.push(l)
    if (st.word.includes(l)) { s.scores[uid] = (s.scores[uid] || 0) + st.word.split('').filter((c) => c === l).length } else st.wrong++
    if (st.word.split('').every((c) => st.guessed.includes(c))) return finish(s, alive(s).map((p) => p.id), 'Mot trouvé !')
    if (st.wrong >= st.max) return finish(s, [], 'Perdu… le mot était ' + st.word + '.')
    st.turn = nextTurn(s, i)
  },
  view(s) {
    const st = s.st
    return { theme: st.theme, mask: st.word.split('').map((c) => (st.guessed.includes(c) || s.phase === 'over' ? c : '_')).join(''), len: st.word.length, guessed: st.guessed, wrong: st.wrong, max: st.max, turn: st.turn }
  },
}

// ---------------------------------------------------------------- 7. Memory
const MEM_SYMBOLS = ['🍎', '🍌', '🍇', '🍓', '🥝', '🍒', '🍑', '🍍', '🥥', '🍉', '🍋', '🥕', '🌽', '🍄', '🧀', '🍩', '🍪', '🍕', '🍔', '🍟', '🌮', '🍣', '🍦', '🍫', '🚀', '⚽', '🎸', '🎲', '🔮', '🐙']
const MEM_SIZES = { p: [4, 3, 6], m: [4, 4, 8], g: [6, 4, 12], xl: [6, 6, 18] }
const memory = {
  min: 1, max: 6,
  init(s) {
    const [w, h, pairs] = MEM_SIZES[s.variant] || MEM_SIZES.m
    const sy = sample(MEM_SYMBOLS, pairs)
    s.st = { w, h, cards: shuffle([...sy, ...sy]), open: [], matched: {}, turn: 0, hideAt: 0 }
  },
  act(s, uid, a, now) {
    if (a.type !== 'flip') return
    const i = mustTurn(s, uid), st = s.st
    if (st.hideAt) throw gerr('Patiente un instant…')
    const c = Number(a.i)
    if (!Number.isInteger(c) || c < 0 || c >= st.cards.length || st.matched[c] !== undefined || st.open.includes(c)) return
    st.open.push(c)
    if (st.open.length === 2) {
      const [x, y] = st.open
      if (st.cards[x] === st.cards[y]) {
        st.matched[x] = st.matched[y] = uid
        s.scores[uid] = (s.scores[uid] || 0) + 1
        st.open = []
        if (Object.keys(st.matched).length === st.cards.length) rankByScore(s, 'Toutes les paires sont trouvées.')
      } else st.hideAt = now + 1300
    }
  },
  tick(s, now) {
    const st = s.st
    if (s.phase === 'play' && st.hideAt && now > st.hideAt) { st.hideAt = 0; st.open = []; st.turn = nextTurn(s, st.turn); return true }
    return false
  },
  view(s) {
    const st = s.st
    return { w: st.w, h: st.h, turn: st.turn, open: st.open.map((i) => [i, st.cards[i]]), matched: Object.fromEntries(Object.entries(st.matched).map(([i, u]) => [i, [st.cards[i], u]])), n: st.cards.length }
  },
}

// ---------------------------------------------------------------- 8. Pierre-feuille-ciseaux
const PFC_BEATS = { pierre: 'ciseaux', ciseaux: 'feuille', feuille: 'pierre' }
const pfc = {
  min: 2, max: 2,
  init(s) { const t = s.variant === 'bo5' ? 3 : s.variant === 'bo7' ? 4 : 2; s.st = { target: t, picks: {}, wins: {}, round: 1, last: null } },
  act(s, uid, a) {
    if (a.type !== 'pick' || s.phase !== 'play') return
    const st = s.st
    if (!PFC_BEATS[a.v]) throw gerr('Choix invalide.')
    if (st.picks[uid]) throw gerr('Tu as déjà choisi.')
    st.picks[uid] = a.v
    const [p1, p2] = s.players.map((p) => p.id)
    if (st.picks[p1] && st.picks[p2]) {
      const a1 = st.picks[p1], a2 = st.picks[p2]
      let w = null
      if (a1 !== a2) w = PFC_BEATS[a1] === a2 ? p1 : p2
      st.last = { picks: { ...st.picks }, winner: w, round: st.round }
      st.picks = {}
      st.round++
      if (w) { st.wins[w] = (st.wins[w] || 0) + 1; s.scores[w] = st.wins[w] }
      if (w && st.wins[w] >= st.target) finish(s, [w], 'Manche gagnée.')
    }
  },
  view(s) { const st = s.st; return { target: st.target, wins: st.wins, round: st.round, last: st.last, picked: Object.keys(st.picks) } },
}

// ---------------------------------------------------------------- 9. Devine le nombre
const nombre = {
  min: 1, max: 12,
  init(s) { const hi = s.variant === '1000' ? 1000 : s.variant === '10' ? 10 : 100; s.st = { hi, target: 1 + rnd(hi), feed: [], tries: {} } },
  act(s, uid, a) {
    if (a.type !== 'guess' || s.phase !== 'play') return
    const st = s.st, n = Number(a.n)
    if (!Number.isInteger(n) || n < 1 || n > st.hi) throw gerr(`Un nombre entre 1 et ${st.hi}.`)
    st.tries[uid] = (st.tries[uid] || 0) + 1
    const res = n === st.target ? 0 : n < st.target ? 1 : -1
    st.feed.push({ u: uid, n, r: res })
    if (st.feed.length > 40) st.feed.shift()
    if (res === 0) { s.scores[uid] = Math.max(1, 20 - st.tries[uid]); finish(s, [uid], `Trouvé en ${st.tries[uid]} essai(s) !`) }
  },
  view(s) { return { hi: s.st.hi, feed: s.st.feed, tries: s.st.tries, answer: s.phase === 'over' ? s.st.target : null } },
}

// ---------------------------------------------------------------- 10. Chaîne de mots
const lastLetter = (w) => { const p = plain(w).replace(/ /g, ''); return p[p.length - 1] }
const chaine = {
  min: 2, max: 10,
  init(s, o, now) { s.st = { turn: 0, last: '', used: [], timeMs: 25000, deadline: now + 25000, history: [] } },
  act(s, uid, a, now) {
    if (a.type !== 'word') return
    const i = mustTurn(s, uid), st = s.st
    const w = String(a.word || '').trim().slice(0, 30)
    if (!/^[\p{L}'’-]{2,30}$/u.test(w)) throw gerr('Un seul mot, de 2 lettres ou plus.')
    const pw = plain(w).replace(/ /g, '')
    if (!pw) throw gerr('Mot invalide.')
    if (st.last && pw[0] !== lastLetter(st.last)) throw gerr(`Le mot doit commencer par « ${lastLetter(st.last).toUpperCase()} ».`)
    if (st.used.includes(pw)) throw gerr('Ce mot a déjà été utilisé.')
    st.used.push(pw)
    st.last = w
    st.history.push({ u: uid, w })
    if (st.history.length > 30) st.history.shift()
    s.scores[uid] = (s.scores[uid] || 0) + 1
    st.timeMs = Math.max(8000, st.timeMs - 400)
    st.turn = nextTurn(s, i)
    st.deadline = now + st.timeMs
  },
  tick(s, now) {
    const st = s.st
    if (s.phase !== 'play' || now < st.deadline) return false
    const p = s.players[st.turn]
    p.left = true
    st.history.push({ u: p.id, w: '', out: true })
    const rest = alive(s)
    if (rest.length <= 1) { finish(s, rest.map((x) => x.id), 'Dernier joueur en lice !'); return true }
    st.turn = nextTurn(s, st.turn)
    st.deadline = now + st.timeMs
    return true
  },
  view(s) { const st = s.st; return { turn: st.turn, last: st.last, deadline: st.deadline, history: st.history, out: s.players.filter((p) => p.left).map((p) => p.id), n: st.used.length } },
}

// ---------------------------------------------------------------- 11. Course de frappe
const frappe = {
  min: 1, max: 12,
  init(s, o, now) { s.st = { phrase: pick(D.PHRASES), startAt: now + 4000, progress: {}, done: {}, endAt: now + 4000 + 90000 } },
  act(s, uid, a, now, X) {
    const st = s.st
    if (s.phase !== 'play' || now < st.startAt) return
    if (a.type === 'progress') { const p = Number(a.p); if (p >= 0 && p <= 1 && !st.done[uid]) { st.progress[uid] = Math.round(p * 100) / 100; s.quiet = true; X.fx(s, { kind: 'progress', u: uid, p: st.progress[uid] }) } return }
    if (a.type !== 'done' || st.done[uid]) return
    if (String(a.text || '').trim() !== st.phrase) throw gerr('Le texte ne correspond pas exactement.')
    const ms = now - st.startAt
    if (ms < st.phrase.length * 40) throw gerr('Trop rapide pour être humain.')
    const wpm = Math.round(st.phrase.length / 5 / (ms / 60000))
    st.done[uid] = { ms, wpm }
    st.progress[uid] = 1
    const rank = Object.keys(st.done).length
    s.scores[uid] = Math.max(1, 13 - rank) * 10 + Math.round(wpm / 10)
    if (alive(s).every((p) => st.done[p.id])) frappe.over(s)
  },
  over(s) {
    const st = s.st
    const order = Object.entries(st.done).sort((x, y) => x[1].ms - y[1].ms)
    finish(s, order.length ? [order[0][0]] : [], order.length ? `Gagnant : ${order[0][1].wpm} mots/min` : 'Personne n’a terminé.')
  },
  tick(s, now) {
    const st = s.st
    if (s.phase !== 'play') return false
    if (!st.began && now >= st.startAt) { st.began = true; return true }
    if (now > st.endAt) { frappe.over(s); return true }
    return false
  },
  view(s) { const st = s.st; return { phrase: s.phase === 'play' && !st.began ? '' : st.phrase, startAt: st.startAt, endAt: st.endAt, progress: st.progress, done: st.done } },
}

// ---------------------------------------------------------------- 12. Undercover
const PAIRS = [['Chat', 'Chien'], ['Pizza', 'Tarte flambée'], ['Plage', 'Piscine'], ['Café', 'Thé'], ['Football', 'Rugby'], ['Guitare', 'Violon'], ['Avion', 'Hélicoptère'], ['Montagne', 'Colline'], ['Harry Potter', 'Le Seigneur des anneaux'], ['Facebook', 'Instagram'], ['Minecraft', 'Roblox'], ['Pomme', 'Poire'], ['Lion', 'Tigre'], ['Hôpital', 'Clinique'], ['Chocolat', 'Caramel'], ['Voiture', 'Moto'], ['Pirate', 'Viking'], ['Cinéma', 'Théâtre'], ['Skateboard', 'Trottinette'], ['Sushi', 'Maki'], ['Mer', 'Océan'], ['Roi', 'Empereur'], ['Cuisine', 'Salle à manger'], ['Zombie', 'Vampire'], ['Boulanger', 'Pâtissier'], ['Dragon', 'Dinosaure'], ['Neige', 'Glace'], ['Piano', 'Orgue'], ['Netflix', 'YouTube'], ['Hamburger', 'Sandwich']]
function undercoverVotes(s) {
  const st = s.st, live = alive(s)
  const tally = {}
  for (const v of Object.values(st.votes)) tally[v] = (tally[v] || 0) + 1
  const max = Math.max(0, ...Object.values(tally))
  const top = Object.keys(tally).filter((k) => tally[k] === max)
  st.lastVote = { tally, out: null }
  if (top.length === 1) {
    const p = s.players.find((x) => x.id === top[0])
    p.left = true
    st.lastVote.out = { id: p.id, role: st.roles[p.id] }
  }
  st.votes = {}
  const left = alive(s)
  const under = left.find((p) => st.roles[p.id] === 'under')
  if (!under) { for (const p of s.players) if (st.roles[p.id] === 'civ') s.scores[p.id] = 1; return finish(s, s.players.filter((p) => st.roles[p.id] === 'civ').map((p) => p.id), 'L’intrus est démasqué !') }
  if (left.length <= 2) { s.scores[under.id] = 1; return finish(s, [under.id], 'L’intrus a survécu !') }
  st.phase = 'discuss'
  st.round++
}
const undercover = {
  min: 3, max: 12,
  init(s) {
    const pair = pick(PAIRS), flip = rnd(2), [civ, und] = flip ? [pair[1], pair[0]] : pair
    const intr = pick(s.players).id
    s.st = { civ, und, roles: Object.fromEntries(s.players.map((p) => [p.id, p.id === intr ? 'under' : 'civ'])), phase: 'discuss', votes: {}, round: 1, lastVote: null }
  },
  act(s, uid, a) {
    const st = s.st
    if (s.phase !== 'play') return
    const me = s.players.find((p) => p.id === uid)
    if (!me || me.left) throw gerr('Tu es éliminé.')
    if (a.type === 'tovote') { if (st.phase === 'discuss') { st.phase = 'vote'; st.votes = {} } return }
    if (a.type === 'vote' && st.phase === 'vote') {
      const t = s.players.find((p) => p.id === a.target)
      if (!t || t.left || t.id === uid) throw gerr('Vote invalide.')
      st.votes[uid] = t.id
      if (alive(s).every((p) => st.votes[p.id])) undercoverVotes(s)
    }
  },
  view(s, uid) {
    const st = s.st, o = { phase: st.phase, round: st.round, votes: Object.keys(st.votes), lastVote: st.lastVote, myVote: st.votes[uid] || null }
    o.word = st.roles[uid] ? (st.roles[uid] === 'under' ? st.und : st.civ) : null
    if (s.phase === 'over') { o.roles = st.roles; o.pair = [st.civ, st.und] }
    return o
  },
}

// ---------------------------------------------------------------- 13. Blackjack
const SUITS = ['♠', '♥', '♦', '♣'], RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
const handVal = (h) => { let t = 0, aces = 0; for (const c of h) { if (c.r === 'A') { aces++; t += 11 } else t += 'JQK'.includes(c.r) ? 10 : Number(c.r) } while (t > 21 && aces) { t -= 10; aces-- } return t }
function bjDeal(s) {
  const st = s.st
  st.deck = shuffle(SUITS.flatMap((x) => RANKS.map((r) => ({ r, s: x }))))
  st.hands = {}; st.state = {}; st.dealer = [st.deck.pop(), st.deck.pop()]
  for (const p of alive(s)) { st.hands[p.id] = [st.deck.pop(), st.deck.pop()]; st.state[p.id] = handVal(st.hands[p.id]) === 21 ? 'bj' : 'play' }
  st.turn = -1; st.phase = 'players'
  bjAdvance(s)
}
function bjAdvance(s) {
  const st = s.st
  const live = alive(s)
  const next = live.find((p) => s.players.indexOf(p) > st.turn && st.state[p.id] === 'play')
  if (next) { st.turn = s.players.indexOf(next); return }
  st.turn = -1; st.phase = 'dealer'
  while (handVal(st.dealer) < 17) st.dealer.push(st.deck.pop())
  const dv = handVal(st.dealer)
  st.results = {}
  for (const p of live) {
    const v = handVal(st.hands[p.id]), sts = st.state[p.id]
    let r = 'lose'
    if (sts === 'bust') r = 'lose'
    else if (sts === 'bj') r = dv === 21 && st.dealer.length === 2 ? 'push' : 'bj'
    else if (dv > 21 || v > dv) r = 'win'
    else if (v === dv) r = 'push'
    st.results[p.id] = r
    s.scores[p.id] = (s.scores[p.id] || 0) + (r === 'bj' ? 3 : r === 'win' ? 2 : r === 'push' ? 1 : 0)
  }
  st.phase = 'done'
  s.msg = 'Manche terminée.'
}
const blackjack = {
  min: 1, max: 6,
  init(s) { s.st = { rounds: 1 }; bjDeal(s) },
  act(s, uid, a) {
    const st = s.st
    if (s.phase !== 'play') return
    if (a.type === 'again') { if (st.phase === 'done') { st.rounds++; s.msg = ''; bjDeal(s) } return }
    if (st.phase !== 'players') return
    const i = idxOf(s, uid)
    if (i !== st.turn) throw gerr('Ce n’est pas ton tour.')
    if (a.type === 'hit') {
      st.hands[uid].push(st.deck.pop())
      const v = handVal(st.hands[uid])
      if (v > 21) { st.state[uid] = 'bust'; bjAdvance(s) } else if (v === 21) { st.state[uid] = 'stand'; bjAdvance(s) }
    } else if (a.type === 'stand') { st.state[uid] = 'stand'; bjAdvance(s) }
  },
  view(s) {
    const st = s.st, hide = st.phase === 'players'
    return { phase: st.phase, turn: st.turn, rounds: st.rounds, hands: st.hands, vals: Object.fromEntries(Object.entries(st.hands).map(([k, h]) => [k, handVal(h)])), state: st.state, dealer: hide ? [st.dealer[0], null] : st.dealer, dealerVal: hide ? null : handVal(st.dealer), results: st.results || null }
  },
}

// ---------------------------------------------------------------- 14. Mastermind (coopératif)
const mastermind = {
  min: 1, max: 6,
  init(s) { s.st = { secret: Array.from({ length: 4 }, () => rnd(6)), guesses: [], max: 10 } },
  act(s, uid, a) {
    if (a.type !== 'guess' || s.phase !== 'play') return
    const st = s.st, g = Array.isArray(a.code) ? a.code.map(Number) : []
    if (g.length !== 4 || g.some((x) => !Number.isInteger(x) || x < 0 || x > 5)) throw gerr('Code invalide.')
    let exact = 0
    const cs = {}, cg = {}
    for (let k = 0; k < 4; k++) { if (g[k] === st.secret[k]) exact++; else { cs[st.secret[k]] = (cs[st.secret[k]] || 0) + 1; cg[g[k]] = (cg[g[k]] || 0) + 1 } }
    let part = 0
    for (const k of Object.keys(cg)) part += Math.min(cg[k], cs[k] || 0)
    st.guesses.push({ u: uid, code: g, exact, part })
    if (exact === 4) { s.scores[uid] = (s.scores[uid] || 0) + 10 - st.guesses.length + 1; return finish(s, alive(s).map((p) => p.id), 'Code trouvé !') }
    if (st.guesses.length >= st.max) finish(s, [], 'Perdu… le code était ' + st.secret.map((x) => 'ABCDEF'[x]).join(' ') + '.')
  },
  view(s) { return { guesses: s.st.guesses, max: s.st.max, secret: s.phase === 'over' ? s.st.secret : null } },
}

// ---------------------------------------------------------------- 15. Dessin (on dessine, les autres devinent)
const DRAW_WORDS = ['chat', 'maison', 'soleil', 'voiture', 'arbre', 'poisson', 'avion', 'bateau', 'fleur', 'vélo', 'pizza', 'lune', 'étoile', 'guitare', 'robot', 'château', 'dragon', 'fusée', 'pirate', 'parapluie', 'lunettes', 'montagne', 'ordinateur', 'téléphone', 'escargot', 'girafe', 'éléphant', 'pingouin', 'araignée', 'papillon', 'baleine', 'requin', 'cactus', 'volcan', 'tornade', 'arc-en-ciel', 'bonhomme de neige', 'sapin', 'cadeau', 'gâteau', 'glace', 'hamburger', 'frites', 'banane', 'pomme', 'fraise', 'carotte', 'champignon', 'clé', 'cadenas', 'bougie', 'horloge', 'lampe', 'canapé', 'lit', 'chaise', 'table', 'livre', 'crayon', 'ciseaux', 'marteau', 'tente', 'phare', 'pont', 'tour Eiffel', 'pyramide', 'ninja', 'fantôme', 'zombie', 'sirène', 'licorne', 'astronaute', 'manette', 'casque', 'micro', 'piano', 'tambour', 'ballon', 'raquette', 'médaille', 'couronne', 'épée', 'bouclier', 'trésor', 'carte', 'boussole', 'jumelles', 'appareil photo', 'montre', 'sac à dos', 'chapeau', 'botte', 'chaussette', 'nuage', 'éclair', 'vague', 'île', 'palmier', 'crocodile', 'singe', 'hibou', 'pieuvre', 'abeille', 'coccinelle', 'tortue', 'lapin', 'renard', 'ours', 'loup', 'serpent', 'cheval', 'vache', 'cochon', 'mouton', 'canard', 'oiseau', 'main', 'œil', 'dent', 'cœur', 'bonbon', 'popcorn', 'ski', 'surf', 'tracteur', 'camion', 'train', 'hélicoptère', 'sous-marin', 'ovni', 'planète']
const DRAW_ROUND_MS = 80000
function drawStart(s, now) {
  const st = s.st
  st.word = pick(DRAW_WORDS)
  st.strokes = []
  st.guessed = {}
  st.feed = []
  st.reveal = false
  st.deadline = now + DRAW_ROUND_MS
  st.t0 = now
}
function drawEnd(s, now) {
  const st = s.st
  st.reveal = true
  st.next = now + 4500
}
const dessin = {
  min: 2, max: 10,
  init(s, o, now) { s.st = { turn: 0, round: 1, rounds: s.players.length, strokes: [], strokeN: 0 }; drawStart(s, now) },
  act(s, uid, a, now, X) {
    const st = s.st
    if (s.phase !== 'play' || st.reveal) return
    const me = idxOf(s, uid)
    if (me < 0 || s.players[me].left) return
    if (a.type === 'stroke') {
      if (st.turn !== me) throw gerr('Tu ne dessines pas.')
      const pts = Array.isArray(a.pts) ? a.pts.slice(0, 400).map((n) => Math.max(0, Math.min(1000, Math.round(Number(n) || 0)))) : []
      if (pts.length < 2) return
      const stroke = { pts, c: /^#[0-9a-f]{6}$/i.test(a.c) ? a.c : '#ffffff', w: Math.max(1, Math.min(40, Number(a.w) || 4)) }
      if (st.strokeN > 3000) throw gerr('Trop de traits.')
      st.strokes.push(stroke); st.strokeN += pts.length / 2
      s.quiet = true
      X.fx(s, { kind: 'stroke', stroke })
    } else if (a.type === 'clear') {
      if (st.turn !== me) throw gerr('Tu ne dessines pas.')
      st.strokes = []; st.strokeN = 0
      s.quiet = true
      X.fx(s, { kind: 'clear' })
    } else if (a.type === 'guess') {
      if (st.turn === me || st.guessed[uid]) return
      const g = plain(String(a.text || '').slice(0, 40))
      if (!g) return
      if (g === plain(st.word)) {
        const frac = Math.max(0, (st.deadline - now) / DRAW_ROUND_MS)
        const pts = 50 + Math.round(150 * frac)
        st.guessed[uid] = pts
        s.scores[uid] = (s.scores[uid] || 0) + pts
        const d = s.players[st.turn].id
        s.scores[d] = (s.scores[d] || 0) + 40
        st.feed.push({ u: uid, ok: true })
        if (alive(s).filter((p) => p.id !== d).every((p) => st.guessed[p.id])) drawEnd(s, now)
      } else {
        st.feed.push({ u: uid, t: String(a.text).slice(0, 40) })
        if (st.feed.length > 40) st.feed.shift()
      }
    }
  },
  tick(s, now) {
    const st = s.st
    if (s.phase !== 'play') return false
    if (!st.reveal && now > st.deadline) { drawEnd(s, now); return true }
    if (st.reveal && now > st.next) {
      st.round++
      if (st.round > st.rounds) { rankByScore(s, 'Fin de la partie !'); return true }
      st.turn = nextTurn(s, st.turn)
      drawStart(s, now)
      return true
    }
    return false
  },
  view(s, uid) {
    const st = s.st, drawer = s.players[st.turn] && s.players[st.turn].id
    const mask = st.word.replace(/[^\s'-]/g, (c, i) => (/\s/.test(c) ? ' ' : '_'))
    const hintN = st.reveal ? 0 : Math.min(2, Math.floor((Date.now() - st.t0) / 25000))
    let hint = mask.split('')
    for (let k = 0; k < hintN; k++) { const idx = (k * 3 + 1) % st.word.length; if (hint[idx] === '_') hint[idx] = st.word[idx] }
    return { turn: st.turn, drawer, round: st.round, rounds: st.rounds, deadline: st.deadline, reveal: st.reveal, word: drawer === uid || st.reveal || st.guessed[uid] || s.phase === 'over' ? st.word : null, hint: hint.join(''), strokes: st.strokes, guessed: st.guessed, feed: st.feed }
  },
}

// ---------------------------------------------------------------- 16. Jeux d'arcade « solo » (canvas) en défi commun
const SOLO = {
  snake: ['Serpent', 400, 0], g2048: ['2048', 1000000, 0], breakout: ['Casse-briques', 20000, 0], flappy: ['Oiseau', 1000, 0], dino: ['Course du dinosaure', 60000, 0], invaders: ['Envahisseurs', 50000, 0],
  tetris: ['Blocs', 400000, 0], mines: ['Démineur', 3600, 1], simon: ['Simon', 80, 0], taupes: ['Taupes', 60, 0], reflexe: ['Réflexe', 5000, 1], vise: ['Visée', 3500, 0], clics: ['Cliqueur', 120, 0],
  pong: ['Pong', 700, 0], taquin: ['Taquin', 3600, 1], lights: ['Lights Out', 200, 1],
  runner3d: ['Course 3D', 100000, 0], tour3d: ['Tour 3D', 400, 0], tunnel3d: ['Tunnel', 1000, 0], labyrinthe3d: ['Labyrinthe 3D', 3600, 1], orbite3d: ['Orbite', 100000, 0],
}
const solo = {
  min: 1, max: 20, lateJoin: true,
  init(s, o) { s.st = { id: s.variant, seed: rnd(2 ** 31), diff: ['facile', 'normal', 'difficile'].includes(o && o.difficulty) ? o.difficulty : 'normal', results: {}, live: {} } },
  act(s, uid, a, now, X) {
    const st = s.st, def = SOLO[st.id]
    if (a.type !== 'score' || !def) return
    const n = Math.round(Number(a.score))
    if (!Number.isFinite(n) || n < 0 || n > def[1]) throw gerr('Score refusé.')
    if (a.final) {
      const prev = st.results[uid]
      if (!prev || (def[2] ? n < prev.score : n > prev.score)) st.results[uid] = { score: n, detail: String(a.detail || '').slice(0, 60), tries: ((prev && prev.tries) || 0) + 1 }
      else prev.tries++
      s.scores[uid] = st.results[uid].score
      delete st.live[uid]
    } else { st.live[uid] = n; s.quiet = true; X.fx(s, { kind: 'live', u: uid, score: n }) }
  },
  view(s) { return { id: s.st.id, seed: s.st.seed, diff: s.st.diff, results: s.st.results, live: s.st.live, lower: SOLO[s.st.id] ? SOLO[s.st.id][2] === 1 : false } },
}

// ---------------------------------------------------------------- catalogue
const mapVariants = (obj) => Object.entries(obj).map(([id, v]) => ({ id, name: v.name }))
const ENGINES = {
  align: alignGame, othello, dames, bataille, quiz, pendu, memory, pfc, nombre, chaine, frappe, undercover, blackjack, mastermind, dessin, solo,
}
const CATALOG = [
  { id: 'align', name: 'Morpion & Puissance 4', icon: '❌', cat: 'Plateau', desc: '8 variantes : morpion 3×3, 5×5, 7×7, gomoku, puissance 3, 4, 5 et géant.', min: 2, max: 2, variants: mapVariants(ALIGN) },
  { id: 'othello', name: 'Othello', icon: '⚫', cat: 'Plateau', desc: 'Encadre les pions adverses pour les retourner.', min: 2, max: 2 },
  { id: 'dames', name: 'Dames', icon: '♟️', cat: 'Plateau', desc: 'Dames anglaises : prise obligatoire, rafles, promotion en dame.', min: 2, max: 2 },
  { id: 'bataille', name: 'Bataille navale', icon: '🚢', cat: 'Plateau', desc: 'Coule la flotte adverse. Grille 10×10, 5 navires.', min: 2, max: 2 },
  { id: 'quiz', name: 'Quiz', icon: '🧠', cat: 'Questions', desc: 'Culture générale, vrai/faux, emojis, drapeaux, capitales, calcul mental, anagrammes : plus de 20 thèmes.', min: 1, max: 12, variants: QUIZ_VARIANTS },
  { id: 'pendu', name: 'Pendu', icon: '🔤', cat: 'Mots', desc: 'À tour de rôle, trouvez le mot ensemble.', min: 1, max: 8, variants: Object.keys(D.PENDU).map((k) => ({ id: k, name: k })) },
  { id: 'chaine', name: 'Chaîne de mots', icon: '🔗', cat: 'Mots', desc: 'Chaque mot commence par la dernière lettre du précédent. Le temps raccourcit.', min: 2, max: 10 },
  { id: 'frappe', name: 'Course de frappe', icon: '⌨️', cat: 'Mots', desc: 'Recopie la phrase le plus vite possible.', min: 1, max: 12 },
  { id: 'dessin', name: 'Dessin & devine', icon: '🎨', cat: 'Ambiance', desc: 'Un joueur dessine un mot, les autres le devinent. Plus de 130 mots.', min: 2, max: 10 },
  { id: 'undercover', name: 'Undercover', icon: '🕵️', cat: 'Ambiance', desc: 'Un intrus a un mot proche du vôtre. Discutez en vocal, puis votez.', min: 3, max: 12 },
  { id: 'memory', name: 'Memory', icon: '🃏', cat: 'Réflexion', desc: 'Trouve les paires, chacun son tour.', min: 1, max: 6, variants: [{ id: 'p', name: 'Petit (6 paires)' }, { id: 'm', name: 'Moyen (8 paires)' }, { id: 'g', name: 'Grand (12 paires)' }, { id: 'xl', name: 'Très grand (18 paires)' }] },
  { id: 'mastermind', name: 'Mastermind', icon: '🔐', cat: 'Réflexion', desc: 'Découvrez ensemble le code de 4 couleurs en 10 essais.', min: 1, max: 6 },
  { id: 'nombre', name: 'Devine le nombre', icon: '🔢', cat: 'Réflexion', desc: 'Plus ou moins : le premier qui trouve gagne.', min: 1, max: 12, variants: [{ id: '10', name: '1 à 10' }, { id: '100', name: '1 à 100' }, { id: '1000', name: '1 à 1000' }] },
  { id: 'pfc', name: 'Pierre-feuille-ciseaux', icon: '✂️', cat: 'Duel', desc: 'Au meilleur des 3, 5 ou 7.', min: 2, max: 2, variants: [{ id: 'bo3', name: 'Au meilleur des 3' }, { id: 'bo5', name: 'Au meilleur des 5' }, { id: 'bo7', name: 'Au meilleur des 7' }] },
  { id: 'blackjack', name: 'Blackjack', icon: '🂡', cat: 'Cartes', desc: 'Approche 21 sans le dépasser, contre la banque. Sans argent, juste des points.', min: 1, max: 6 },
]
// jeux ajoutés en v0.17 (échecs, cartes à couleurs, poker, loup-garou) : fichier arcade2.js
const MORE = require('./arcade2.js')({ gerr, finish, alive, shuffle, rnd, pick, mustTurn, nextTurn })
Object.assign(ENGINES, MORE.engines)
CATALOG.push(...MORE.catalog)
const SOLO_LIST = Object.entries(SOLO).map(([id, v]) => ({ id, name: v[0], max: v[1], lower: v[2] === 1 }))

// ---------------------------------------------------------------- module serveur
module.exports = function init(X) {
  const { db, send, readBody, bad, HttpError, clients, push, save } = X
  const dayKey = () => new Date().toLocaleDateString('sv')
  db.arcade = db.arcade || { best: {} }
  db.arcade.stats = db.arcade.stats || {} // classement général : { idJoueur: { jeu: { w: victoires, p: parties } } }
  const sessions = new Map() // idSalon -> session
  const byId = new Map()
  const now = () => Date.now()
  const uname = (id) => (db.users[id] ? db.users[id].username : 'Joueur')
  MORE.setNames(uname)

  function viewFor(s, uid) {
    const eng = ENGINES[s.engine]
    return {
      id: s.id, channelId: s.cid, game: s.game, variant: s.variant, name: s.name, host: s.host, phase: s.phase, msg: s.msg || '', winners: s.winners || [],
      min: eng.min, max: eng.max, lateJoin: !!eng.lateJoin, created: s.created, now: now(),
      players: s.players.map((p) => ({ id: p.id, name: uname(p.id), left: !!p.left, score: s.scores[p.id] || 0 })),
      st: s.phase === 'lobby' ? null : eng.view(s, uid),
    }
  }
  function countResult(s) { // classement général : une fois par partie terminée
    if (s.counted || s.phase !== 'over' || s.engine === 'solo') return
    s.counted = true
    const win = new Set(s.winners || [])
    for (const p of s.players) {
      const row = ((db.arcade.stats[p.id] = db.arcade.stats[p.id] || {})[s.game] = db.arcade.stats[p.id][s.game] || { w: 0, p: 0 })
      row.p++
      if (win.has(p.id)) row.w++
    }
    save()
  }
  // Une « salle » est un salon de serveur OU une conversation privée (appel privé : on joue à deux pendant l'appel)
  function findRoom(user, cid) {
    const d = db.dms && db.dms[cid]
    if (d) {
      if (!d.users.includes(user.id)) throw new HttpError(404, 'Conversation introuvable.')
      return { dm: true, id: cid, users: d.users }
    }
    return X.findChannelServer(user, cid)
  }
  function notify(s, closed) {
    if (!closed) countResult(s)
    const srv = X.serverOfChannel(s.cid)
    if (!srv) {
      const d = db.dms && db.dms[s.cid]
      if (d) for (const c of clients) if (d.users.includes(c.userId)) push(c, 'arcade', { channelId: s.cid, session: closed ? null : viewFor(s, c.userId) })
      return
    }
    const ch = srv.channels.find((c) => c.id === s.cid)
    for (const c of clients) {
      if (!srv.members[c.userId] || !X.canSee(srv, c.userId, ch)) continue
      push(c, 'arcade', { channelId: s.cid, session: closed ? null : viewFor(s, c.userId) })
    }
  }
  function fx(s, data) {
    const srv = X.serverOfChannel(s.cid)
    if (!srv) {
      const d = db.dms && db.dms[s.cid]
      if (d) for (const c of clients) if (d.users.includes(c.userId) && s.players.some((p) => p.id === c.userId)) push(c, 'arcade_fx', { channelId: s.cid, sid: s.id, ...data })
      return
    }
    for (const c of clients) if (srv.members[c.userId] && s.players.some((p) => p.id === c.userId)) push(c, 'arcade_fx', { channelId: s.cid, sid: s.id, ...data })
  }
  const E = { fx }
  function engineAct(s, uid, a) {
    const eng = ENGINES[s.engine]
    s.quiet = false
    try {
      eng.act(s, uid, a, now(), E)
    } catch (e) {
      if (e && e.game) throw bad(e.message)
      throw e
    }
  }
  function catalogEntry(id) { return CATALOG.find((g) => g.id === id) }

  function create(cid, user, game, variant, opts) {
    const srv = findRoom(user, cid)
    const eng = ENGINES[game === 'solo' ? 'solo' : game]
    let name, engine = game
    if (game.startsWith('solo:')) { engine = 'solo'; variant = game.slice(5); if (!SOLO[variant]) throw bad('Jeu inconnu.'); name = SOLO[variant][0] }
    else { const c = catalogEntry(game); if (!c || !ENGINES[game]) throw bad('Jeu inconnu.'); name = c.name; if (c.variants) { const v = c.variants.find((x) => x.id === variant) || c.variants[0]; variant = v.id; if (game === 'align' || game === 'quiz' || game === 'memory' || game === 'pfc' || game === 'nombre' || game === 'pendu') name = c.name + ' — ' + v.name } else variant = '' }
    const old = sessions.get(cid)
    if (old && old.phase === 'play' && old.host !== user.id && now() - old.created < 30 * 60e3 && old.players.some((p) => !p.left)) throw bad('Une partie est déjà en cours dans ce salon. Demande à son lanceur de la terminer.')
    if (old) byId.delete(old.id)
    const s = { id: 'g' + crypto.randomBytes(5).toString('hex'), cid, sid: srv.id, game: game.startsWith('solo:') ? game : game, engine, variant: variant || '', name, host: user.id, phase: 'lobby', players: [{ id: user.id }], scores: {}, winners: [], msg: '', created: now(), opts: opts || {}, st: null }
    if (engine === 'solo') { const e = ENGINES.solo; s.phase = 'lobby' }
    sessions.set(cid, s); byId.set(s.id, s)
    return s
  }
  function start(s) {
    const eng = ENGINES[s.engine]
    const live = alive(s)
    if (live.length < eng.min) throw bad(`Il faut au moins ${eng.min} joueur${eng.min > 1 ? 's' : ''}.`)
    if (live.length > eng.max) throw bad(`${eng.max} joueurs maximum.`)
    s.players = live
    try { eng.init(s, s.opts, now()) } catch (e) { if (e && e.game) throw bad(e.message); throw e }
    s.phase = 'play'
    s.msg = ''
  }

  function sessionOf(user, sid) {
    const s = byId.get(sid)
    if (!s) throw new HttpError(404, 'Partie introuvable.')
    findRoom(user, s.cid)
    return s
  }

  setInterval(() => {
    const t = now()
    for (const s of [...sessions.values()]) {
      if (t - s.created > 6 * 3600e3) { sessions.delete(s.cid); byId.delete(s.id); notify(s, true); continue }
      const eng = ENGINES[s.engine]
      if (s.phase === 'play' && eng.tick) { let ch = false; try { ch = eng.tick(s, t) } catch (e) { console.error('arcade tick', e) } if (ch) notify(s) }
    }
  }, 700).unref()

  function recordBest(uid, id, score) {
    const def = SOLO[id]
    if (!def) return
    const b = (db.arcade.best[id] = db.arcade.best[id] || {})
    const prev = b[uid]
    if (!prev || (def[2] ? score < prev.score : score > prev.score)) { b[uid] = { score, at: now() }; save() }
  }

  // Défi du jour : un jeu d'arcade choisi chaque jour (le même pour tout le monde), bonus une fois par jour
  const DAILY_BONUS = 40
  function dailyGame(d = dayKey()) {
    const ids = Object.keys(SOLO)
    let h = 0
    for (const ch of d) h = (h * 31 + ch.charCodeAt(0)) >>> 0
    return ids[h % ids.length]
  }
  function dailyBoard(d = dayKey()) {
    db.arcade.daily = db.arcade.daily || {}
    for (const k of Object.keys(db.arcade.daily)) if (k !== d) delete db.arcade.daily[k] // on ne garde que le jour en cours
    return (db.arcade.daily[d] = db.arcade.daily[d] || {})
  }
  function dailyRecord(user, id, score) {
    if (id !== dailyGame() || !Number.isFinite(score)) return null
    const board = dailyBoard()
    const def = SOLO[id]
    const prev = board[user.id]
    const better = !prev || (def[2] ? score < prev.score : score > prev.score)
    let bonus = 0
    if (!prev) {
      bonus = DAILY_BONUS
      if (X.eco && X.earn) { X.eco(user); X.earn(user, bonus); if (X.checkBadges) X.checkBadges(user) }
    }
    if (better) board[user.id] = { score, at: now() }
    save()
    return { bonus, best: better }
  }

  async function handle(req, res, p, method, url, user) {
    if (p === '/api/arcade/daily' && method === 'GET') {
      const id = dailyGame(), def = SOLO[id], board = dailyBoard()
      const rows = Object.entries(board).map(([u, v]) => ({ name: uname(u), score: v.score })).sort((a, b) => (def[2] ? a.score - b.score : b.score - a.score)).slice(0, 5)
      send(res, 200, { game: id, name: def[0], lower: def[2] === 1, bonus: DAILY_BONUS, done: Boolean(board[user.id]), mine: board[user.id] ? board[user.id].score : null, rows })
      return true
    }
    let m
    if (p === '/api/arcade/games' && method === 'GET') { send(res, 200, { games: CATALOG, solo: SOLO_LIST }); return true }
    if (p === '/api/arcade/best' && method === 'GET') {
      const id = String(url.searchParams.get('game') || '')
      const def = SOLO[id]
      if (!def) throw bad('Jeu inconnu.')
      const rows = Object.entries(db.arcade.best[id] || {}).map(([u, v]) => ({ userId: u, name: uname(u), score: v.score, at: v.at }))
      rows.sort((a, b) => (def[2] ? a.score - b.score : b.score - a.score))
      send(res, 200, { game: id, lower: def[2] === 1, rows: rows.slice(0, 10) })
      return true
    }
    if (p === '/api/arcade/leaderboard' && method === 'GET') {
      const rows = Object.entries(db.arcade.stats).map(([u, g]) => {
        const tot = Object.values(g).reduce((a, x) => ({ w: a.w + x.w, p: a.p + x.p }), { w: 0, p: 0 })
        return { userId: u, name: uname(u), wins: tot.w, played: tot.p, byGame: g }
      }).filter((r) => r.played > 0).sort((a, b) => b.wins - a.wins || a.played - b.played).slice(0, 20)
      send(res, 200, { rows })
      return true
    }
    if ((m = /^\/api\/channels\/([\w-]+)\/arcade$/.exec(p))) {
      findRoom(user, m[1])
      if (method === 'GET') { const s = sessions.get(m[1]); send(res, 200, { session: s ? viewFor(s, user.id) : null }); return true }
      if (method === 'POST') {
        const b = await readBody(req)
        const s = create(m[1], user, String(b.game || ''), String(b.variant || ''), { difficulty: b.difficulty })
        if (s.engine === 'solo') { /* pas d'attente : lobby libre, démarrage par le lanceur */ }
        notify(s)
        send(res, 200, { session: viewFor(s, user.id) })
        return true
      }
    }
    if ((m = /^\/api\/arcade\/([\w-]+)\/(join|leave|start|close|act)$/.exec(p)) && method === 'POST') {
      const s = sessionOf(user, m[1]), act = m[2], eng = ENGINES[s.engine]
      if (act === 'join') {
        const ex = s.players.find((x) => x.id === user.id)
        if (ex) ex.left = false
        else {
          if (s.phase !== 'lobby' && !eng.lateJoin) throw bad('La partie a déjà commencé.')
          if (alive(s).length >= eng.max) throw bad('La partie est pleine.')
          s.players.push({ id: user.id })
        }
      } else if (act === 'leave') {
        const ex = s.players.find((x) => x.id === user.id)
        if (!ex) throw bad('Tu n’es pas dans cette partie.')
        if (s.phase === 'lobby') s.players = s.players.filter((x) => x !== ex)
        else {
          ex.left = true
          if (s.phase === 'play' && eng.onLeave) {
            const live = alive(s)
            if (!live.length) { sessions.delete(s.cid); byId.delete(s.id); notify(s, true); send(res, 200, { ok: true }); return true }
            if (live.length < eng.min) finish(s, live.length === 1 ? [live[0].id] : [], 'Un joueur est parti.')
            else eng.onLeave(s, s.players.indexOf(ex), now())
          } else if (s.phase === 'play') {
            const live = alive(s)
            if (!live.length) { sessions.delete(s.cid); byId.delete(s.id); notify(s, true); send(res, 200, { ok: true }); return true }
            if (live.length < eng.min && s.engine !== 'solo') finish(s, live.length === 1 && s.players.length > 1 ? [live[0].id] : [], 'Un joueur est parti.')
            else if (s.st && s.st.turn === s.players.indexOf(ex) && typeof s.st.turn === 'number') s.st.turn = nextTurn(s, s.st.turn)
          }
        }
        if (s.host === user.id) { const h = alive(s)[0]; if (h) s.host = h.id }
      } else if (act === 'start') {
        if (s.host !== user.id) throw bad('Seul le lanceur peut démarrer la partie.')
        if (s.phase === 'play') throw bad('La partie est déjà en cours.')
        if (s.phase === 'over') { s.phase = 'lobby'; s.scores = {}; s.winners = []; s.players = alive(s) }
        start(s)
      } else if (act === 'close') {
        if (s.host !== user.id && s.phase !== 'over' && Date.now() - s.created < 30 * 60e3) {
          const srv = findRoom(user, s.cid)
          if (!srv.dm && (!X.has || !X.has(srv, user.id, 'manage_channels'))) throw bad('Seul le lanceur peut fermer cette partie.')
        }
        sessions.delete(s.cid); byId.delete(s.id)
        notify(s, true)
        send(res, 200, { ok: true })
        return true
      } else {
        const b = await readBody(req)
        if (s.phase !== 'play') throw bad('La partie n’est pas en cours.')
        if (typeof b !== 'object' || !b) throw bad('Action invalide.')
        engineAct(s, user.id, b)
        if (s.engine === 'solo' && b.final) {
          const sc = Math.round(Number(b.score))
          recordBest(user.id, s.variant, sc)
          const dr = SOLO[s.variant] && sc >= 0 && sc <= SOLO[s.variant][1] ? dailyRecord(user, s.variant, sc) : null
          if (dr && dr.bonus) { send(res, 200, { ok: true, dailyBonus: dr.bonus }); notify(s); return true }
        }
        if (s.quiet) { send(res, 200, { ok: true }); return true }
      }
      notify(s)
      send(res, 200, { ok: true })
      return true
    }
    return false
  }
  return { handle, sessions, CATALOG }
}
module.exports.engines = ENGINES
module.exports.catalog = CATALOG
module.exports.buildQuiz = buildQuiz
module.exports.helpers = { more: MORE.helpers, alignWin, flips, othMoves, handVal, dAll, dInit, nextTurn, undercoverVotes, placeShips }

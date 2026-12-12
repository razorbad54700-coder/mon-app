// MonApp — salle de jeux, nouveaux jeux (v0.17) : échecs, cartes à couleurs, poker, loup-garou.
// Reçoit les utilitaires d'arcade.js (H) et renvoie { engines, catalog }. Aucune dépendance.
'use strict'
const Chess = require('./chess.js')

module.exports = function build(H) {
  const { gerr, finish, alive, shuffle, rnd, pick, mustTurn, nextTurn } = H
  const names = { fn: () => 'Joueur' } // arcade.js y met la fonction qui donne le pseudo
  const pidx = (s, uid) => s.players.findIndex((p) => p.id === uid)

  // ======================================================================== ÉCHECS
  const chess = {
    min: 2, max: 2,
    init(s) {
      if (rnd(2)) s.players = [s.players[1], s.players[0]] // les blancs sont tirés au sort
      s.st = { g: Chess.newGame(), turn: 0, last: null, captured: { w: [], b: [] }, drawOffer: null, status: 'play' }
    },
    act(s, uid, a) {
      const st = s.st, me = pidx(s, uid)
      if (me < 0 || s.players[me].left) throw gerr('Tu ne joues pas cette partie.')
      if (a.type === 'resign') { const o = s.players[1 - me]; return finish(s, [o.id], 'Abandon.') }
      if (a.type === 'draw') {
        if (st.drawOffer && st.drawOffer !== uid) return finish(s, [], 'Nulle par accord.')
        st.drawOffer = uid; s.msg = 'Nulle proposée.'; return
      }
      if (a.type === 'refuse') { st.drawOffer = null; s.msg = ''; return }
      if (a.type !== 'move') return
      mustTurn(s, uid)
      const from = Number(a.from), to = Number(a.to), promo = a.promo ? String(a.promo) : undefined
      const ms = Chess.legal(st.g).filter((m) => m.from === from && m.to === to)
      if (!ms.length) throw gerr('Coup impossible.')
      const m = ms.length > 1 ? ms.find((x) => x.promo === (promo || 'q')) : ms[0]
      if (!m) throw gerr('Promotion invalide.')
      const mover = st.g.turn
      const taken = m.ep ? st.g.board[m.to + (mover === 'w' ? 8 : -8)] : st.g.board[m.to]
      if (taken && taken !== ' ') st.captured[mover].push(taken)
      st.g = Chess.play(st.g, m)
      st.last = [m.from, m.to]
      st.drawOffer = null; s.msg = ''
      st.turn = 1 - st.turn
      st.status = Chess.status(st.g)
      if (st.status === 'mate') { s.scores[uid] = (s.scores[uid] || 0) + 1; return finish(s, [uid], 'Échec et mat !') }
      if (st.status !== 'play') return finish(s, [], { stalemate: 'Pat : partie nulle.', draw50: 'Règle des 50 coups : nulle.', insufficient: 'Matériel insuffisant : nulle.', repetition: 'Triple répétition : nulle.' }[st.status])
    },
    view(s, uid) {
      const st = s.st, me = pidx(s, uid)
      const mine = s.phase === 'play' && me === st.turn
      const moves = mine ? Chess.legal(st.g).map((m) => ({ from: m.from, to: m.to, promo: m.promo || null })) : []
      return {
        board: st.g.board, turn: st.turn, white: s.players[0].id, check: Chess.inCheck(st.g) ? st.g.turn : null, last: st.last, captured: st.captured,
        drawOffer: st.drawOffer, status: st.status, moves, full: st.g.full,
      }
    },
  }

  // ======================================================================== CARTES À COULEURS
  const COL = ['R', 'J', 'V', 'B']
  const cardPts = (c) => (c.c === 'N' ? 50 : 'SRD'.includes(c.v) ? 20 : Number(c.v))
  const ccDeck = () => {
    const d = []
    for (const c of COL) { d.push({ c, v: '0' }); for (let i = 0; i < 2; i++) for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'S', 'R', 'D']) d.push({ c, v }) }
    for (let i = 0; i < 4; i++) { d.push({ c: 'N', v: 'W' }); d.push({ c: 'N', v: 'F' }) }
    return shuffle(d)
  }
  const ccOk = (st, c) => c.c === 'N' || c.c === st.color || c.v === st.top.v
  function ccDraw(st, n) {
    const out = []
    for (let i = 0; i < n; i++) {
      if (!st.pile.length) { const keep = st.disc.pop(); st.pile = shuffle(st.disc); st.disc = [keep] }
      if (!st.pile.length) break
      out.push(st.pile.pop())
    }
    return out
  }
  function ccNext(s, from, steps = 1) {
    const st = s.st, n = s.players.length
    let i = from
    for (let k = 0; k < steps; k++) { do { i = (i + st.dir + n) % n } while (s.players[i].left) }
    return i
  }
  const ccName = (s, i) => (s.players[i] ? names.fn(s.players[i].id) : 'Joueur')
  const cartes = {
    min: 2, max: 8,
    init(s) {
      const st = { pile: ccDeck(), disc: [], hands: {}, dir: 1, turn: 0, color: 'R', top: null, drawn: null, log: [] }
      for (const p of s.players) st.hands[p.id] = ccDraw(st, 7)
      let first
      do { first = st.pile.pop(); if (first.c === 'N') st.pile.unshift(first) } while (first.c === 'N') // la première carte n'est jamais une joker
      st.disc.push(first); st.top = first; st.color = first.c
      st.turn = rnd(s.players.length)
      s.st = st
      if (first.v === 'S') st.turn = ccNext(s, st.turn)
      else if (first.v === 'R') st.dir = -1
      else if (first.v === 'D') { st.hands[s.players[st.turn].id].push(...ccDraw(st, 2)); st.turn = ccNext(s, st.turn) }
      s.st = st
    },
    act(s, uid, a) {
      const st = s.st, me = mustTurn(s, uid), hand = st.hands[uid]
      if (a.type === 'draw') {
        if (st.drawn !== null) throw gerr('Tu as déjà pioché : joue la carte ou passe.')
        const c = ccDraw(st, 1)[0]
        if (!c) throw gerr('Plus de cartes à piocher.')
        hand.push(c)
        if (ccOk(st, c)) { st.drawn = hand.length - 1; return }
        st.log = [`${ccName(s, me)} pioche.`]; st.turn = ccNext(s, me); return
      }
      if (a.type === 'pass') {
        if (st.drawn === null) throw gerr('Pioche d’abord.')
        st.drawn = null; st.log = [`${ccName(s, me)} passe.`]; st.turn = ccNext(s, me); return
      }
      if (a.type !== 'play') return
      const i = Number(a.i)
      const c = hand[i]
      if (!c) throw gerr('Carte inconnue.')
      if (st.drawn !== null && i !== st.drawn) throw gerr('Tu ne peux jouer que la carte piochée.')
      if (!ccOk(st, c)) throw gerr('Cette carte ne va pas.')
      let color = c.c
      if (c.c === 'N') { color = COL.includes(a.color) ? a.color : null; if (!color) throw gerr('Choisis une couleur.') }
      hand.splice(i, 1); st.drawn = null
      st.disc.push(c); st.top = c; st.color = color
      const nm = ccName(s, me)
      st.log = [`${nm} joue.`]
      if (!hand.length) {
        const pts = s.players.filter((p) => p.id !== uid).reduce((t, p) => t + (st.hands[p.id] || []).reduce((x, k) => x + cardPts(k), 0), 0)
        s.scores[uid] = (s.scores[uid] || 0) + pts
        return finish(s, [uid], `${nm} a posé sa dernière carte et gagne ${pts} points.`)
      }
      if (hand.length === 1) st.log.push(`${nm} n’a plus qu’une carte !`)
      let nxt = ccNext(s, me)
      if (c.v === 'S') { st.log.push(`${ccName(s, nxt)} passe son tour.`); nxt = ccNext(s, nxt) }
      else if (c.v === 'R') {
        if (alive(s).length === 2) { st.log.push(`${ccName(s, nxt)} passe son tour.`); nxt = ccNext(s, nxt) } else { st.dir = -st.dir; nxt = ccNext(s, me) }
      } else if (c.v === 'D') { st.hands[s.players[nxt].id].push(...ccDraw(st, 2)); st.log.push(`${ccName(s, nxt)} pioche 2 cartes.`); nxt = ccNext(s, nxt) }
      else if (c.v === 'F') { st.hands[s.players[nxt].id].push(...ccDraw(st, 4)); st.log.push(`${ccName(s, nxt)} pioche 4 cartes.`); nxt = ccNext(s, nxt) }
      st.turn = nxt
    },
    onLeave(s, idx) {
      const st = s.st
      if (!st) return
      const p = s.players[idx]
      st.pile.unshift(...(st.hands[p.id] || [])); st.hands[p.id] = []
      if (st.turn === idx) { st.drawn = null; st.turn = ccNext(s, idx) }
    },
    view(s, uid) {
      const st = s.st
      return {
        top: st.top, color: st.color, dir: st.dir, turn: st.turn, pile: st.pile.length, hand: st.hands[uid] || [], drawn: st.drawn, log: st.log,
        counts: Object.fromEntries(s.players.map((p) => [p.id, (st.hands[p.id] || []).length])),
        hands: s.phase === 'over' ? st.hands : undefined,
      }
    },
  }

  // ======================================================================== POKER (Texas hold'em, jetons fictifs)
  const RK = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }
  const rkStr = (r) => RK[r] || String(r)
  const SU = ['♠', '♥', '♦', '♣']
  const pkDeck = () => shuffle(SU.flatMap((_, su) => Array.from({ length: 13 }, (_, k) => ({ r: k + 2, s: su }))))
  const cardView = (c) => (c ? { r: rkStr(c.r), s: SU[c.s] } : null)
  // évalue la meilleure main de 5 cartes parmi 5 à 7 ; renvoie [catégorie, ...départages] (plus grand = meilleur)
  function score5(cs) {
    const rs = cs.map((c) => c.r).sort((a, b) => b - a)
    const flush = cs.every((c) => c.s === cs[0].s)
    const uniq = [...new Set(rs)]
    let straightHigh = 0
    if (uniq.length === 5) { if (rs[0] - rs[4] === 4) straightHigh = rs[0]; else if (rs[0] === 14 && rs[1] === 5) straightHigh = 5 }
    const cnt = {}; for (const r of rs) cnt[r] = (cnt[r] || 0) + 1
    const groups = Object.entries(cnt).map(([r, n]) => [n, +r]).sort((a, b) => b[0] - a[0] || b[1] - a[1])
    const shape = groups.map((g) => g[0]).join('')
    const ranks = groups.map((g) => g[1])
    if (straightHigh && flush) return [8, straightHigh]
    if (shape === '41') return [7, ...ranks]
    if (shape === '32') return [6, ...ranks]
    if (flush) return [5, ...rs]
    if (straightHigh) return [4, straightHigh]
    if (shape === '311') return [3, ...ranks]
    if (shape === '221') return [2, ...ranks]
    if (shape === '2111') return [1, ...ranks]
    return [0, ...rs]
  }
  const cmpScore = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d } return 0 }
  function best7(cs) {
    let best = null
    const n = cs.length
    for (let a = 0; a < n - 4; a++) for (let b = a + 1; b < n - 3; b++) for (let c = b + 1; c < n - 2; c++) for (let d = c + 1; d < n - 1; d++) for (let e = d + 1; e < n; e++) {
      const sc = score5([cs[a], cs[b], cs[c], cs[d], cs[e]])
      if (!best || cmpScore(sc, best) > 0) best = sc
    }
    return best
  }
  const HAND_NAMES = ['Carte haute', 'Une paire', 'Deux paires', 'Brelan', 'Quinte', 'Couleur', 'Full', 'Carré', 'Quinte flush']
  const handName = (sc) => (sc[0] === 8 && sc[1] === 14 ? 'Quinte flush royale' : HAND_NAMES[sc[0]])
  const BLINDS = [[10, 20], [15, 30], [25, 50], [50, 100], [75, 150], [100, 200], [150, 300], [200, 400], [300, 600], [500, 1000]]
  const ACT_MS = 45000

  function pkStart(s, now) {
    const st = s.st
    const live = s.players.filter((p) => !p.left && st.chips[p.id] > 0)
    if (live.length < 2) { const w = live[0] || alive(s)[0]; return finish(s, w ? [w.id] : [], 'Il ne reste qu’un joueur.') }
    st.hand++
    const lvl = Math.min(BLINDS.length - 1, Math.floor((st.hand - 1) / 6))
    st.sb = BLINDS[lvl][0]; st.bb = BLINDS[lvl][1]
    st.deck = pkDeck(); st.board = []; st.hole = {}; st.bet = {}; st.total = {}; st.folded = {}; st.allin = {}; st.acted = {}; st.results = null; st.reveal = {}
    st.stage = 'preflop'
    // le bouton passe au joueur suivant qui a encore des jetons
    const order = s.players.map((p, i) => i)
    let d = st.dealer
    do { d = (d + 1) % s.players.length } while (s.players[d].left || st.chips[s.players[d].id] <= 0)
    st.dealer = d
    const nextLive = (from) => { let i = from; do { i = (i + 1) % s.players.length } while (s.players[i].left || st.chips[s.players[i].id] <= 0); return i }
    for (const p of s.players) { if (p.left || st.chips[p.id] <= 0) { st.folded[p.id] = true; continue } st.hole[p.id] = [st.deck.pop(), st.deck.pop()]; st.bet[p.id] = 0; st.total[p.id] = 0 }
    const heads = live.length === 2
    const sbI = heads ? d : nextLive(d), bbI = nextLive(sbI)
    const post = (i, amt) => { const p = s.players[i]; const a = Math.min(amt, st.chips[p.id]); st.chips[p.id] -= a; st.bet[p.id] += a; st.total[p.id] += a; if (st.chips[p.id] === 0) st.allin[p.id] = true }
    post(sbI, st.sb); post(bbI, st.bb)
    st.curBet = st.bb; st.minRaise = st.bb
    st.turn = nextLive(bbI)
    st.lastRaiser = null
    st.log = [`Main n°${st.hand} — blindes ${st.sb}/${st.bb}.`]
    st.deadline = now + ACT_MS
    pkSkipIfDone(s, now)
  }
  const pkContenders = (s) => s.players.filter((p) => st_(s).hole[p.id] && !st_(s).folded[p.id])
  const st_ = (s) => s.st
  const pkCanAct = (s, p) => !p.left && st_(s).hole[p.id] && !st_(s).folded[p.id] && !st_(s).allin[p.id]
  function pkSkipIfDone(s, now) { // enchaîne les tours quand plus personne ne peut miser
    const st = s.st
    if (pkContenders(s).length <= 1) return pkShowdown(s, now)
    const able = s.players.filter((p) => pkCanAct(s, p))
    if (able.length <= 1 && (able.length === 0 || st.bet[able[0].id] >= st.curBet)) { // personne (ou un seul joueur sans adversaire à relancer) : on distribue le reste
      while (st.stage !== 'showdown' && st.stage !== 'river') pkAdvanceStage(s, now, true)
      return pkShowdown(s, now)
    }
  }
  function pkAdvanceStage(s, now, silent) {
    const st = s.st
    for (const p of s.players) if (st.bet[p.id] !== undefined) st.bet[p.id] = 0
    st.curBet = 0; st.minRaise = st.bb; st.acted = {}; st.lastRaiser = null
    if (st.stage === 'preflop') { st.board.push(st.deck.pop(), st.deck.pop(), st.deck.pop()); st.stage = 'flop' }
    else if (st.stage === 'flop') { st.board.push(st.deck.pop()); st.stage = 'turn' }
    else if (st.stage === 'turn') { st.board.push(st.deck.pop()); st.stage = 'river' }
    else if (st.stage === 'river') { st.stage = 'showdown'; return }
    // le premier à parler est le premier joueur actif après le bouton
    let i = st.dealer
    for (let k = 0; k < s.players.length; k++) { i = (i + 1) % s.players.length; if (pkCanAct(s, s.players[i])) break }
    st.turn = i
    st.deadline = now + ACT_MS
  }
  function pkShowdown(s, now) {
    const st = s.st
    const cont = pkContenders(s)
    // pots (principal + annexes) d'après les mises totales : un pot par palier de mise des joueurs encore en lice
    const pots = []
    const levels = [...new Set(cont.map((p) => st.total[p.id]))].sort((x, y) => x - y)
    let prev = 0
    for (const lvl of levels) {
      let amt = 0
      for (const p of s.players) amt += Math.max(0, Math.min(st.total[p.id] || 0, lvl) - prev)
      const elig = cont.filter((p) => st.total[p.id] >= lvl).map((p) => p.id)
      if (amt) pots.push({ amt, elig })
      prev = lvl
    }
    const left = s.players.reduce((t, p) => t + Math.max(0, (st.total[p.id] || 0) - prev), 0)
    if (left && pots.length) pots[pots.length - 1].amt += left
    const scores = {}
    if (cont.length > 1) for (const p of cont) scores[p.id] = best7([...st.hole[p.id], ...st.board])
    const winners = {}, res = []
    for (const pot of pots) {
      let elig = pot.elig.filter((id) => st.hole[id])
      if (!elig.length) continue
      let top = elig
      if (cont.length > 1) { const m = elig.reduce((b, id) => (cmpScore(scores[id], scores[b]) > 0 ? id : b), elig[0]); top = elig.filter((id) => cmpScore(scores[id], scores[m]) === 0) }
      const share = Math.floor(pot.amt / top.length)
      let extra = pot.amt - share * top.length
      // les jetons restants vont au premier gagnant après le bouton
      const ordered = [...top].sort((a, b) => ((pidx(s, a) - st.dealer + s.players.length) % s.players.length) - ((pidx(s, b) - st.dealer + s.players.length) % s.players.length))
      for (const id of ordered) { const g = share + (extra > 0 ? 1 : 0); if (extra > 0) extra--; st.chips[id] += g; winners[id] = (winners[id] || 0) + g }
    }
    for (const [id, g] of Object.entries(winners)) res.push({ id, won: g, hand: scores[id] ? handName(scores[id]) : null })
    st.results = res
    st.stage = 'showdown'
    if (cont.length > 1) for (const p of cont) st.reveal[p.id] = true
    st.log = res.map((r) => `${nameOf(s, r.id)} gagne ${r.won}${r.hand ? ' (' + r.hand + ')' : ''}.`)
    st.nextAt = now + 7000
    st.deadline = 0
    for (const p of s.players) s.scores[p.id] = st.chips[p.id]
    for (const p of s.players) if (st.chips[p.id] <= 0 && !st.out[p.id]) st.out[p.id] = true
  }
  const nameOf = (s, id) => names.fn(id)
  function pkAfterAction(s, now) {
    const st = s.st
    if (pkContenders(s).length <= 1) return pkShowdown(s, now)
    // le tour de mise est-il terminé ?
    const act = s.players.filter((p) => pkCanAct(s, p))
    const done = act.every((p) => st.acted[p.id] && st.bet[p.id] === st.curBet)
    if (done) {
      pkAdvanceStage(s, now)
      if (st.stage === 'showdown') return pkShowdown(s, now)
      return pkSkipIfDone(s, now)
    }
    let i = st.turn
    for (let k = 0; k < s.players.length; k++) { i = (i + 1) % s.players.length; if (pkCanAct(s, s.players[i]) && !(st.acted[s.players[i].id] && st.bet[s.players[i].id] === st.curBet)) break }
    st.turn = i
    st.deadline = now + ACT_MS
  }
  const poker = {
    min: 2, max: 8,
    init(s, o, now) {
      s.st = { hand: 0, dealer: rnd(s.players.length), chips: Object.fromEntries(s.players.map((p) => [p.id, 1000])), out: {}, log: [], stage: 'preflop', board: [], hole: {}, bet: {}, total: {}, folded: {}, allin: {}, acted: {}, curBet: 0, minRaise: 20, turn: 0 }
      for (const p of s.players) s.scores[p.id] = 1000
      pkStart(s, now)
    },
    act(s, uid, a, now) {
      const st = s.st, me = pidx(s, uid)
      if (me < 0) throw gerr('Tu ne joues pas cette partie.')
      if (a.type === 'next') { if (st.stage === 'showdown' && s.phase === 'play') pkNext(s, now); return }
      if (st.stage === 'showdown') throw gerr('La main est terminée.')
      if (st.turn !== me) throw gerr('Ce n’est pas ton tour.')
      const p = s.players[me]
      if (!pkCanAct(s, p)) throw gerr('Tu ne peux plus agir.')
      const mine = st.chips[uid], toCall = st.curBet - st.bet[uid]
      const put = (n) => { st.chips[uid] -= n; st.bet[uid] += n; st.total[uid] += n; if (st.chips[uid] === 0) st.allin[uid] = true }
      if (a.type === 'fold') { st.folded[uid] = true; st.log = [`${nameOf(s, uid)} se couche.`] }
      else if (a.type === 'check') { if (toCall > 0) throw gerr('Tu dois suivre ou te coucher.'); st.acted[uid] = true; st.log = [`${nameOf(s, uid)} checke.`] }
      else if (a.type === 'call') { if (toCall <= 0) throw gerr('Rien à suivre : checke.'); const n = Math.min(toCall, mine); put(n); st.acted[uid] = true; st.log = [`${nameOf(s, uid)} suit ${n}.`] }
      else if (a.type === 'raise' || a.type === 'allin') {
        const to = a.type === 'allin' ? st.bet[uid] + mine : Math.floor(Number(a.to))
        if (!Number.isFinite(to)) throw gerr('Montant invalide.')
        const need = to - st.bet[uid]
        if (need > mine) throw gerr('Pas assez de jetons.')
        const isAll = need === mine
        if (to <= st.curBet && !isAll) throw gerr('Ta relance doit dépasser la mise actuelle.')
        if (to < st.curBet + st.minRaise && !isAll) throw gerr(`Relance minimum : ${st.curBet + st.minRaise}.`)
        put(need)
        if (to > st.curBet) {
          if (to - st.curBet >= st.minRaise) { st.minRaise = to - st.curBet; st.acted = {} } // une vraie relance rouvre les mises
          st.curBet = to
        }
        st.acted[uid] = true
        st.log = [`${nameOf(s, uid)} ${isAll ? 'fait tapis' : 'relance'} à ${to}.`]
      } else return
      pkAfterAction(s, now)
    },
    tick(s, t) {
      const st = s.st
      if (!st) return false
      if (st.stage === 'showdown') { if (st.nextAt && t >= st.nextAt) { pkNext(s, t); return true } return false }
      if (st.deadline && t >= st.deadline) {
        const p = s.players[st.turn]
        if (!p) return false
        const uid = p.id, toCall = st.curBet - st.bet[uid]
        if (toCall <= 0) { st.acted[uid] = true; st.log = [`${nameOf(s, uid)} checke (temps écoulé).`] } else { st.folded[uid] = true; st.log = [`${nameOf(s, uid)} se couche (temps écoulé).`] }
        pkAfterAction(s, t)
        return true
      }
      return false
    },
    onLeave(s, idx, now) {
      const st = s.st
      if (!st) return
      const p = s.players[idx]
      st.folded[p.id] = true
      if (st.stage === 'showdown') return
      const left = s.players.filter((x) => !x.left && st.chips[x.id] + (st.total[x.id] || 0) > 0)
      if (left.length < 2) { pkShowdown(s, now || Date.now()); return }
      pkAfterAction(s, now || Date.now())
    },
    view(s, uid) {
      const st = s.st
      return {
        hand: st.hand, dealer: st.dealer, stage: st.stage, board: st.board.map(cardView), pot: s.players.reduce((t, p) => t + (st.total[p.id] || 0), 0),
        curBet: st.curBet, minRaise: st.minRaise, turn: st.turn, deadline: st.deadline, sb: st.sb, bb: st.bb, log: st.log, results: st.results, nextAt: st.nextAt || 0,
        me: { hole: (st.hole[uid] || []).map(cardView), toCall: Math.max(0, st.curBet - (st.bet[uid] || 0)) },
        seats: Object.fromEntries(s.players.map((p) => [p.id, {
          chips: st.chips[p.id], bet: st.bet[p.id] || 0, folded: !!st.folded[p.id] || !st.hole[p.id], allin: !!st.allin[p.id], out: st.chips[p.id] <= 0 && !st.hole[p.id],
          hole: st.reveal[p.id] || p.id === uid ? (st.hole[p.id] || []).map(cardView) : (st.hole[p.id] ? [null, null] : []),
        }])),
      }
    },
  }
  function pkNext(s, now) {
    const st = s.st
    const live = s.players.filter((p) => !p.left && st.chips[p.id] > 0)
    if (live.length < 2) {
      const w = live[0]
      return finish(s, w ? [w.id] : [], w ? `${nameOf(s, w.id)} remporte tous les jetons !` : 'Fin de partie.')
    }
    pkStart(s, now)
  }


  // ======================================================================== LOUP-GAROU (narrateur automatique)
  const W_ROLES = { loup: 'Loup-garou', villageois: 'Villageois', voyante: 'Voyante', sorciere: 'Sorcière', chasseur: 'Chasseur' }
  const W_MS = { loups: 40000, voyante: 30000, sorciere: 35000, discuss: 150000, vote: 60000, hunter: 30000, dawn: 6000 }
  const wfAliveIds = (s) => s.players.filter((p) => !s.st.dead[p.id]).map((p) => p.id)
  const wfWolves = (s) => wfAliveIds(s).filter((id) => s.st.roles[id] === 'loup')
  const wfRoleId = (s, role) => { const id = Object.keys(s.st.roles).find((k) => s.st.roles[k] === role); return id && !s.st.dead[id] ? id : null }
  const wfFake = (now) => now + 4000 + rnd(4000) // une étape sans acteur vivant dure autant qu'une vraie : on ne devine pas qui est mort
  function wfLog(st, t) { st.log.push(t); if (st.log.length > 14) st.log.shift() }
  function wfKill(s, id, by) {
    const st = s.st
    if (st.dead[id]) return
    st.dead[id] = { role: st.roles[id], by, day: st.day }
    if (st.roles[id] === 'chasseur') st.hunterPending = id
  }
  function wfWin(s) {
    const st = s.st
    const wolves = wfWolves(s).length, others = wfAliveIds(s).length - wolves
    if (wolves === 0) return 'village'
    if (wolves >= others) return 'loups'
    return null
  }
  function wfEnd(s, side) {
    const st = s.st
    const win = s.players.filter((p) => (st.roles[p.id] === 'loup') === (side === 'loups')).map((p) => p.id)
    for (const id of win) s.scores[id] = (s.scores[id] || 0) + 1
    finish(s, win, side === 'loups' ? 'Les loups-garous ont dévoré le village !' : 'Le village a éliminé tous les loups-garous !')
  }
  function wfNight(s, now) {
    const st = s.st
    st.phase = 'night'; st.step = 'loups'; st.deadline = now + W_MS.loups
    st.wolfVotes = {}; st.victim = null; st.healed = false; st.poisoned = null; st.seerLooked = false; st.witchDone = false; st.ready = {}; st.votes = {}
    wfLog(st, `Nuit ${st.day} : le village s’endort…`)
  }
  function wfStepDone(s, now) {
    const st = s.st
    if (st.step === 'loups') {
      const tally = {}
      for (const t of Object.values(st.wolfVotes)) tally[t] = (tally[t] || 0) + 1
      let best = Math.max(0, ...Object.values(tally))
      let top = Object.keys(tally).filter((k) => tally[k] === best)
      if (!top.length) top = wfAliveIds(s).filter((id) => st.roles[id] !== 'loup')
      st.victim = pick(top)
      st.step = 'voyante'; st.deadline = wfRoleId(s, 'voyante') ? now + W_MS.voyante : wfFake(now)
    } else if (st.step === 'voyante') {
      const w = wfRoleId(s, 'sorciere')
      st.step = 'sorciere'; st.deadline = w && (st.witch.heal || st.witch.poison) ? now + W_MS.sorciere : wfFake(now)
    } else if (st.step === 'sorciere') wfDawn(s, now)
  }
  function wfDawn(s, now) {
    const st = s.st
    const dead = []
    if (st.victim && !st.healed) { wfKill(s, st.victim, 'loups'); dead.push(st.victim) }
    if (st.poisoned && !st.dead[st.poisoned]) { wfKill(s, st.poisoned, 'sorciere'); dead.push(st.poisoned) }
    st.phase = 'dawn'; st.step = 'dawn'; st.deadline = now + W_MS.dawn
    if (!dead.length) wfLog(st, 'Le jour se lève : personne n’est mort cette nuit.')
    else for (const id of dead) wfLog(st, `Le jour se lève : ${names.fn(id)} est mort(e). Il/elle était ${W_ROLES[st.roles[id]]}.`)
  }
  function wfAfter(s, now, next) { // après des morts : tir du chasseur, victoire, puis suite
    const st = s.st
    if (st.hunterPending) { st.phase = 'hunter'; st.step = 'chasseur'; st.deadline = now + W_MS.hunter; st.after = next; return }
    const w = wfWin(s)
    if (w) return wfEnd(s, w)
    if (next === 'night') { st.day++; wfNight(s, now) } else { st.phase = 'discuss'; st.step = 'discuss'; st.deadline = now + W_MS.discuss; st.ready = {}; wfLog(st, 'Discutez en vocal : qui est un loup-garou ?') }
  }
  function wfVoteResult(s, now) {
    const st = s.st
    const tally = {}
    for (const t of Object.values(st.votes)) if (t) tally[t] = (tally[t] || 0) + 1
    const best = Math.max(0, ...Object.values(tally))
    const top = Object.keys(tally).filter((k) => tally[k] === best)
    if (!best || top.length !== 1) wfLog(st, 'Égalité : personne n’est éliminé.')
    else { wfKill(s, top[0], 'vote'); wfLog(st, `Le village élimine ${names.fn(top[0])}. Il/elle était ${W_ROLES[st.roles[top[0]]]}.`) }
    wfAfter(s, now, 'night')
  }
  function wfCheck(s, now) { // l'étape en cours est-elle terminée ?
    const st = s.st
    if (s.phase !== 'play') return
    if (st.phase === 'night') {
      if (st.step === 'loups') { const w = wfWolves(s); if (w.every((id) => st.wolfVotes[id])) wfStepDone(s, now) }
      else if (st.step === 'voyante') { if (wfRoleId(s, 'voyante') && st.seerLooked) wfStepDone(s, now) }
      else if (st.step === 'sorciere') { if (wfRoleId(s, 'sorciere') && st.witchDone) wfStepDone(s, now) }
    } else if (st.phase === 'discuss') {
      const n = wfAliveIds(s).length
      if (Object.keys(st.ready).filter((id) => !st.dead[id]).length * 2 > n) { st.phase = 'vote'; st.step = 'vote'; st.deadline = now + W_MS.vote; st.votes = {}; wfLog(st, 'Le vote commence.') }
    } else if (st.phase === 'vote') {
      if (wfAliveIds(s).every((id) => id in st.votes)) wfVoteResult(s, now)
    }
  }
  const loups = {
    min: 5, max: 16,
    init(s, o, now) {
      const n = s.players.length
      const wolves = n >= 12 ? 3 : n >= 8 ? 2 : 1
      const list = ['voyante']
      if (n >= 6) list.push('sorciere')
      if (n >= 7) list.push('chasseur')
      while (list.length < n - wolves) list.push('villageois')
      for (let i = 0; i < wolves; i++) list.push('loup')
      const roles = shuffle(list)
      s.st = { roles: Object.fromEntries(s.players.map((p, i) => [p.id, roles[i]])), dead: {}, day: 1, log: [], witch: { heal: true, poison: true }, seen: {}, hunterPending: null, phase: 'night', step: 'loups', deadline: 0 }
      wfNight(s, now)
    },
    act(s, uid, a, now) {
      const st = s.st
      if (!s.players.some((p) => p.id === uid)) throw gerr('Tu ne joues pas cette partie.')
      if (st.dead[uid] && !(st.phase === 'hunter' && st.hunterPending === uid)) throw gerr('Tu es mort : regarde la suite en silence.')
      const alive = (id) => id && s.players.some((p) => p.id === id) && !st.dead[id]
      if (st.phase === 'night' && st.step === 'loups' && a.type === 'wolfvote') {
        if (st.roles[uid] !== 'loup') throw gerr('Tu n’es pas un loup-garou.')
        if (!alive(a.target) || st.roles[a.target] === 'loup') throw gerr('Choisis un villageois vivant.')
        st.wolfVotes[uid] = a.target
      } else if (st.phase === 'night' && st.step === 'voyante' && a.type === 'look') {
        if (st.roles[uid] !== 'voyante') throw gerr('Tu n’es pas la voyante.')
        if (st.seerLooked) throw gerr('Tu as déjà regardé cette nuit.')
        if (!alive(a.target) || a.target === uid) throw gerr('Cible invalide.')
        st.seen[a.target] = st.roles[a.target]; st.seerLooked = true
      } else if (st.phase === 'night' && st.step === 'sorciere' && ['heal', 'poison', 'skip'].includes(a.type)) {
        if (st.roles[uid] !== 'sorciere') throw gerr('Tu n’es pas la sorcière.')
        if (st.witchDone) throw gerr('Déjà fait.')
        if (a.type === 'heal') { if (!st.witch.heal || !st.victim) throw gerr('Impossible de soigner.'); st.witch.heal = false; st.healed = true }
        else if (a.type === 'poison') { if (!st.witch.poison) throw gerr('Plus de poison.'); if (!alive(a.target) || a.target === uid) throw gerr('Cible invalide.'); st.witch.poison = false; st.poisoned = a.target }
        st.witchDone = true
      } else if (st.phase === 'discuss' && a.type === 'tovote') {
        st.ready[uid] = true
      } else if (st.phase === 'vote' && a.type === 'vote') {
        if (a.target && (!alive(a.target) || a.target === uid)) throw gerr('Vote invalide.')
        st.votes[uid] = a.target || null
      } else if (st.phase === 'hunter' && a.type === 'shoot') {
        if (st.hunterPending !== uid) throw gerr('Tu n’es pas le chasseur.')
        if (!alive(a.target)) throw gerr('Cible invalide.')
        wfKill(s, a.target, 'chasseur'); wfLog(st, `Le chasseur tire sur ${names.fn(a.target)}. Il/elle était ${W_ROLES[st.roles[a.target]]}.`)
        st.hunterPending = null
        wfAfter(s, now, st.after)
        return
      } else return
      wfCheck(s, now)
    },
    tick(s, t) {
      const st = s.st
      if (!st || !st.deadline || t < st.deadline) return false
      if (st.phase === 'night') wfStepDone(s, t)
      else if (st.phase === 'dawn') wfAfter(s, t, 'discuss')
      else if (st.phase === 'discuss') { st.phase = 'vote'; st.step = 'vote'; st.deadline = t + W_MS.vote; st.votes = {}; wfLog(st, 'Le temps de discussion est écoulé : place au vote.') }
      else if (st.phase === 'vote') wfVoteResult(s, t)
      else if (st.phase === 'hunter') { wfLog(st, 'Le chasseur n’a pas tiré.'); st.hunterPending = null; wfAfter(s, t, st.after) }
      return true
    },
    onLeave(s, idx, now) {
      const st = s.st
      if (!st) return
      const id = s.players[idx].id
      if (st.dead[id]) return
      st.dead[id] = { role: st.roles[id], by: 'parti', day: st.day }
      wfLog(st, `${names.fn(id)} a quitté la partie (${W_ROLES[st.roles[id]]}).`)
      st.wolfVotes && delete st.wolfVotes[id]
      if (st.hunterPending === id) st.hunterPending = null
      const w = wfWin(s)
      if (w) return wfEnd(s, w)
      wfCheck(s, now || Date.now())
    },
    view(s, uid) {
      const st = s.st, role = st.roles[uid], over = s.phase === 'over'
      const dead = !!st.dead[uid]
      const o = {
        phase: st.phase, step: st.step, day: st.day, deadline: st.deadline, log: st.log,
        me: { role: role || null, alive: !dead },
        players: s.players.map((p) => ({ id: p.id, alive: !st.dead[p.id], role: st.dead[p.id] || over ? st.roles[p.id] : null, by: st.dead[p.id] ? st.dead[p.id].by : null })),
        ready: Object.keys(st.ready || {}), voted: Object.keys(st.votes || {}),
        myVote: st.votes ? st.votes[uid] ?? null : null,
        counts: { alive: wfAliveIds(s).length, wolves: over ? undefined : undefined },
      }
      if (role === 'loup') { o.wolves = s.players.filter((p) => st.roles[p.id] === 'loup').map((p) => p.id); o.wolfVotes = st.wolfVotes }
      if (role === 'voyante') o.seen = st.seen
      if (role === 'sorciere' && st.step === 'sorciere' && st.phase === 'night') { o.victim = st.victim; o.potions = st.witch; o.witchDone = st.witchDone } else if (role === 'sorciere') o.potions = st.witch
      if (st.phase === 'hunter') o.hunter = st.hunterPending
      if (over) o.roles = st.roles
      return o
    },
  }

  return {
    setNames: (fn) => { names.fn = fn },
    helpers: { best7, score5, cmpScore, handName },
    engines: { chess, cartes, poker, loups },
    catalog: [
      { id: 'chess', name: 'Échecs', icon: '♞', cat: 'Plateau', desc: 'Les vraies règles : roque, prise en passant, promotion, échec et mat, pat et nulles. Abandon et proposition de nulle.', min: 2, max: 2 },
      { id: 'cartes', name: 'Cartes à couleurs', icon: '🎴', cat: 'Cartes', desc: 'Pose une carte de la même couleur ou du même chiffre. Sauts de tour, changements de sens, +2, jokers et +4. Le premier sans carte gagne.', min: 2, max: 8 },
      { id: 'poker', name: 'Poker Texas Hold’em', icon: '♠', cat: 'Cartes', desc: 'Jetons fictifs (1000 chacun), blindes qui montent, tapis et pots annexes. Le dernier avec des jetons gagne.', min: 2, max: 8 },
      { id: 'loups', name: 'Loup-garou', icon: '🐺', cat: 'Ambiance', desc: 'Le village s’endort… Les loups dévorent, la voyante enquête, la sorcière soigne ou empoisonne, le chasseur se venge. Discutez en vocal. 5 à 16 joueurs.', min: 5, max: 16 },
    ],
  }
}

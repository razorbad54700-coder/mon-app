// Tetris, Démineur, Simon, Taupes
import type { SoloGame } from './types'
import {
  C, backdrop, burst, button, circle, clamp, drawParts, easeOut, fillRR, glow, hud, lerp, noGlow, readyScreen,
  runGame, shuffle, stepParts, strokeRR, txt, hit, type G2, type Part, type Rect,
} from './kit'

const isStartKey = (e: KeyboardEvent) =>
  e.key === ' ' || e.key === 'Enter' || e.key.startsWith('Arrow') || e.key.length === 1

/* ====================================================================== */
/* TETRIS                                                                  */
/* ====================================================================== */
type TPiece = { name: string; color: string; m: number[][] }
const TPIECES: TPiece[] = [
  { name: 'I', color: '#4dd0e1', m: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]] },
  { name: 'O', color: '#ffd166', m: [[1, 1], [1, 1]] },
  { name: 'T', color: '#b388ff', m: [[0, 1, 0], [1, 1, 1], [0, 0, 0]] },
  { name: 'S', color: '#3ddc97', m: [[0, 1, 1], [1, 1, 0], [0, 0, 0]] },
  { name: 'Z', color: '#ff5d6c', m: [[1, 1, 0], [0, 1, 1], [0, 0, 0]] },
  { name: 'J', color: '#5b8cff', m: [[1, 0, 0], [1, 1, 1], [0, 0, 0]] },
  { name: 'L', color: '#ff9f5a', m: [[0, 0, 1], [1, 1, 1], [0, 0, 0]] },
]
const rotCW = (m: number[][]) => {
  const n = m.length
  const o: number[][] = Array.from({ length: n }, () => Array(n).fill(0))
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) o[c][n - 1 - r] = m[r][c]
  return o
}
const KICKS: [number, number][] = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [-1, -1], [1, -1], [0, -2]]

type TBtn = { id: 'l' | 'd' | 'r' | 'rot' | 'drop'; r: Rect; label: string }

function arrowTri(g: G2, cx: number, cy: number, s: number, ang: number, color: string) {
  g.save()
  g.translate(cx, cy)
  g.rotate(ang)
  g.beginPath()
  g.moveTo(s, 0)
  g.lineTo(-s * 0.7, -s * 0.85)
  g.lineTo(-s * 0.7, s * 0.85)
  g.closePath()
  g.fillStyle = color
  g.fill()
  g.restore()
}

export const tetrisGame: SoloGame = {
  id: 'tetris',
  name: 'Tetris',
  icon: '🧩',
  desc: 'Empile les pièces, complète des lignes pour les faire disparaître. Plus tu enchaînes de lignes d\'un coup, plus tu marques. La vitesse augmente tous les 10 lignes. Fin quand la pile touche le haut.',
  controls: 'Flèches ou ZQSD : bouger / tourner (haut), bas : descente douce, Espace : chute ; boutons tactiles à l\'écran',
  kind: '2d',
  unit: 'pts',
  maxScore: 400000,
  start(ctx) {
    const W = 480
    const H = 640
    return runGame(ctx, W, H, (st) => {
      const COLS = 10
      const ROWS = 20
      const CELL = 24
      const BX = 24
      const BY = 52
      const diff = ctx.difficulty
      const startLevel = diff === 'difficile' ? 5 : 1
      const slow = diff === 'facile' ? 1.35 : 1
      const SCORES = [0, 100, 300, 500, 800]

      let board: number[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(-1))
      let cur: { k: number; m: number[][]; x: number; y: number } | null = null
      let bag: number[] = []
      const queue: number[] = []
      let phase: 'ready' | 'play' | 'clear' | 'over' = 'ready'
      let score = 0
      let lines = 0
      let level = startLevel
      let gT = 0
      let lockT = 0
      let lockResets = 0
      let dasDir = 0
      let dasT = 0
      let sdT = 0
      let clearT = 0
      let clearRows: number[] = []
      let label = ''
      let labelT = 0
      let t = 0
      const parts: Part[] = []
      const held = { l: new Set<number | string>(), r: new Set<number | string>(), d: new Set<number | string>() }
      const pressed = new Map<number, TBtn['id']>()

      const by = 548
      const bw = 84
      const bh = 72
      const btns: TBtn[] = [
        { id: 'l', label: 'Gauche', r: { x: 16, y: by, w: bw, h: bh } },
        { id: 'd', label: 'Bas', r: { x: 16 + (bw + 7), y: by, w: bw, h: bh } },
        { id: 'r', label: 'Droite', r: { x: 16 + (bw + 7) * 2, y: by, w: bw, h: bh } },
        { id: 'rot', label: 'Tourner', r: { x: 16 + (bw + 7) * 3, y: by, w: bw, h: bh } },
        { id: 'drop', label: 'Chute', r: { x: 16 + (bw + 7) * 4, y: by, w: bw, h: bh } },
      ]

      const refill = () => {
        while (queue.length < 5) {
          if (!bag.length) bag = shuffle(st.rng, [0, 1, 2, 3, 4, 5, 6])
          queue.push(bag.pop() as number)
        }
      }
      const collide = (m: number[][], x: number, y: number) => {
        for (let r = 0; r < m.length; r++)
          for (let c = 0; c < m.length; c++) {
            if (!m[r][c]) continue
            const bx = x + c
            const byy = y + r
            if (bx < 0 || bx >= COLS || byy >= ROWS) return true
            if (byy >= 0 && board[byy][bx] >= 0) return true
          }
        return false
      }
      const spawn = () => {
        refill()
        const k = queue.shift() as number
        refill()
        const m = TPIECES[k].m.map((r) => r.slice())
        let first = 0
        while (first < m.length && !m[first].some((v) => v)) first++
        cur = { k, m, x: Math.floor((COLS - m.length) / 2), y: -first }
        gT = 0
        lockT = 0
        lockResets = 0
        if (collide(cur.m, cur.x, cur.y)) gameOver()
      }
      const gameOver = () => {
        if (phase === 'over') return
        phase = 'over'
        held.l.clear()
        held.r.clear()
        held.d.clear()
        dasDir = 0
        st.shake(8)
        st.sfx.beep(180, 0.5, 'sawtooth', 0.07)
        st.end(score, `${lines} ligne${lines > 1 ? 's' : ''} · niveau ${level}`)
      }
      const touchLock = () => {
        if (cur && collide(cur.m, cur.x, cur.y + 1) && lockResets < 12) {
          lockResets++
          lockT = 0
        }
      }
      const tryMove = (dx: number, dy: number) => {
        if (!cur || phase !== 'play') return false
        if (collide(cur.m, cur.x + dx, cur.y + dy)) return false
        cur.x += dx
        cur.y += dy
        if (dx) {
          touchLock()
          st.sfx.beep(220, 0.025, 'square', 0.02)
        }
        return true
      }
      const rotate = () => {
        if (!cur || phase !== 'play' || cur.k === 1) return
        const rm = rotCW(cur.m)
        for (const [kx, ky] of KICKS) {
          if (!collide(rm, cur.x + kx, cur.y + ky)) {
            cur.m = rm
            cur.x += kx
            cur.y += ky
            touchLock()
            st.sfx.beep(330, 0.04, 'triangle', 0.04)
            return
          }
        }
      }
      const ghostY = () => {
        if (!cur) return 0
        let y = cur.y
        while (!collide(cur.m, cur.x, y + 1)) y++
        return y
      }
      const hardDrop = () => {
        if (!cur || phase !== 'play') return
        const gy = ghostY()
        const d = gy - cur.y
        if (d > 0) {
          score += d * 2
          st.score(score)
          for (let r = 0; r < cur.m.length; r++)
            for (let c = 0; c < cur.m.length; c++)
              if (cur.m[r][c]) burst(parts, BX + (cur.x + c) * CELL + CELL / 2, BY + (gy + r) * CELL + CELL, 1, TPIECES[cur.k].color, 80, 0.3, 3)
        }
        cur.y = gy
        st.shake(2, 0.1)
        lock()
      }
      const lock = () => {
        if (!cur) return
        let above = false
        for (let r = 0; r < cur.m.length; r++)
          for (let c = 0; c < cur.m.length; c++) {
            if (!cur.m[r][c]) continue
            const yy = cur.y + r
            const xx = cur.x + c
            if (yy < 0) above = true
            else board[yy][xx] = cur.k
          }
        st.sfx.beep(140, 0.06, 'square', 0.05)
        cur = null
        if (above) {
          gameOver()
          return
        }
        const full: number[] = []
        for (let r = 0; r < ROWS; r++) if (board[r].every((v) => v >= 0)) full.push(r)
        if (full.length) {
          const gain = SCORES[full.length] * level
          score += gain
          lines += full.length
          st.score(score)
          label = full.length === 4 ? 'TETRIS !' : full.length === 3 ? 'Triple' : full.length === 2 ? 'Double' : 'Simple'
          labelT = 1.2
          for (const r of full) for (let c = 0; c < COLS; c++) burst(parts, BX + c * CELL + CELL / 2, BY + r * CELL + CELL / 2, 1, TPIECES[board[r][c]].color, 140, 0.5, 3)
          full.forEach((_, i) => st.sfx.beep(440 + i * 110, 0.1, 'triangle', 0.06, i * 0.05))
          const nl = startLevel + Math.floor(lines / 10)
          if (nl > level) {
            level = nl
            st.sfx.beep(880, 0.2, 'triangle', 0.07, 0.2)
          }
          clearRows = full
          if (st.reduced) finishClear()
          else {
            phase = 'clear'
            clearT = 0.28
          }
          return
        }
        spawn()
      }
      const finishClear = () => {
        const keep = board.filter((_, i) => !clearRows.includes(i))
        while (keep.length < ROWS) keep.unshift(Array(COLS).fill(-1))
        board = keep
        clearRows = []
        if (phase !== 'over') phase = 'play'
        spawn()
      }
      const hdir = () => (held.l.size && !held.r.size ? -1 : held.r.size && !held.l.size ? 1 : 0)
      const press = (a: 'l' | 'r' | 'd', id: number | string) => {
        if (phase !== 'play') return
        held[a].add(id)
        if (a === 'd') {
          sdT = 0
          return
        }
        const nd = hdir()
        if (nd !== dasDir) {
          dasDir = nd
          if (nd) {
            tryMove(nd, 0)
            dasT = 0.17
          }
        }
      }
      const release = (a: 'l' | 'r' | 'd', id: number | string) => {
        held[a].delete(id)
        if (a === 'd') return
        const nd = hdir()
        if (nd !== dasDir) {
          dasDir = nd
          if (nd) dasT = 0.12
        }
      }
      const begin = () => {
        if (phase !== 'ready') return
        phase = 'play'
        refill()
        spawn()
      }
      const clearHeld = () => {
        held.l.clear()
        held.r.clear()
        held.d.clear()
        pressed.clear()
        dasDir = 0
      }
      const fallIv = () => {
        const lv = Math.min(level, 20)
        return Math.max(0.025, Math.pow(0.8 - (lv - 1) * 0.007, lv - 1)) * slow
      }

      const drawCell = (g: G2, x: number, y: number, s: number, color: string, alpha = 1) => {
        g.globalAlpha = alpha
        fillRR(g, x + 1, y + 1, s - 2, s - 2, 4, color)
        g.fillStyle = 'rgba(255,255,255,0.28)'
        g.fillRect(x + 4, y + 3, s - 8, 3)
        g.fillStyle = 'rgba(0,0,0,0.22)'
        g.fillRect(x + 4, y + s - 6, s - 8, 3)
        g.globalAlpha = 1
      }
      const drawMini = (g: G2, k: number, cx: number, cy: number, s: number) => {
        const p = TPIECES[k]
        let minR = 9
        let maxR = -1
        let minC = 9
        let maxC = -1
        p.m.forEach((row, r) => row.forEach((v, c) => {
          if (v) {
            minR = Math.min(minR, r)
            maxR = Math.max(maxR, r)
            minC = Math.min(minC, c)
            maxC = Math.max(maxC, c)
          }
        }))
        const w = (maxC - minC + 1) * s
        const h = (maxR - minR + 1) * s
        p.m.forEach((row, r) => row.forEach((v, c) => {
          if (v) drawCell(g, cx - w / 2 + (c - minC) * s, cy - h / 2 + (r - minR) * s, s, p.color)
        }))
      }
      const drawBtnIcon = (g: G2, id: TBtn['id'], cx: number, cy: number, on: boolean) => {
        const col = on ? '#0f1115' : C.text
        if (id === 'l') arrowTri(g, cx, cy, 13, Math.PI, col)
        else if (id === 'r') arrowTri(g, cx, cy, 13, 0, col)
        else if (id === 'd') arrowTri(g, cx, cy, 13, Math.PI / 2, col)
        else if (id === 'rot') {
          g.beginPath()
          g.arc(cx, cy, 13, Math.PI * 0.15, Math.PI * 1.75)
          g.strokeStyle = col
          g.lineWidth = 4
          g.lineCap = 'round'
          g.stroke()
          g.lineCap = 'butt'
          arrowTri(g, cx + 13 * Math.cos(Math.PI * 1.75) + 1, cy + 13 * Math.sin(Math.PI * 1.75) - 1, 7, Math.PI * 1.75 + Math.PI / 2, col)
        } else {
          g.fillStyle = col
          g.fillRect(cx - 13, cy + 11, 26, 4)
          arrowTri(g, cx, cy - 6, 9, Math.PI / 2, col)
          arrowTri(g, cx, cy + 3, 9, Math.PI / 2, col)
        }
      }

      return {
        key(e, down) {
          const k = e.key.toLowerCase()
          if (phase === 'ready') {
            if (down && isStartKey(e)) begin()
            return e.key === ' ' || e.key.startsWith('Arrow')
          }
          let act: 'l' | 'r' | 'd' | 'rot' | 'drop' | null = null
          if (k === 'arrowleft' || k === 'q' || k === 'a') act = 'l'
          else if (k === 'arrowright' || k === 'd') act = 'r'
          else if (k === 'arrowdown' || k === 's') act = 'd'
          else if (k === 'arrowup' || k === 'z' || k === 'w' || k === 'x') act = 'rot'
          else if (k === ' ' || k === 'enter') act = 'drop'
          if (!act) return false
          if (act === 'l' || act === 'r' || act === 'd') {
            if (down) {
              if (!e.repeat) press(act, 'k')
            } else release(act, 'k')
          } else if (down && !e.repeat) {
            if (act === 'rot') rotate()
            else hardDrop()
          }
          return true
        },
        pointer(kind, p, e) {
          if (kind === 'down') {
            if (phase === 'ready') {
              begin()
              return
            }
            if (phase !== 'play') return
            for (const b of btns) {
              if (!hit(p, b.r)) continue
              if (b.id === 'rot') rotate()
              else if (b.id === 'drop') hardDrop()
              else {
                pressed.set(e.pointerId, b.id)
                press(b.id, e.pointerId)
              }
              return
            }
            if (p.x >= BX && p.x <= BX + COLS * CELL && p.y >= BY && p.y <= BY + ROWS * CELL) rotate()
          } else if (kind === 'up') {
            const a = pressed.get(e.pointerId)
            if (a === 'l' || a === 'r' || a === 'd') release(a, e.pointerId)
            pressed.delete(e.pointerId)
          }
        },
        onPause() {
          clearHeld()
        },
        update(dt) {
          t += dt
          labelT = Math.max(0, labelT - dt)
          stepParts(parts, dt, 120)
          if (phase === 'clear') {
            clearT -= dt
            if (clearT <= 0) finishClear()
            return
          }
          if (phase !== 'play' || !cur) return
          if (dasDir) {
            dasT -= dt
            while (dasT <= 0) {
              tryMove(dasDir, 0)
              dasT += 0.05
            }
          }
          const soft = held.d.size > 0
          const iv = soft ? Math.min(fallIv(), 0.04) : fallIv()
          gT += dt
          while (gT >= iv && cur) {
            gT -= iv
            if (!tryMove(0, 1)) {
              gT = 0
              break
            }
            if (soft) {
              score += 1
              st.score(score)
            }
          }
          if (cur && collide(cur.m, cur.x, cur.y + 1)) {
            lockT += dt
            if (lockT >= 0.5) lock()
          } else lockT = 0
        },
        draw(g) {
          backdrop(g, W, H, C.purple)
          hud(g, W, `Score ${score}`, '', `Niveau ${level}`, 28)
          // plateau
          fillRR(g, BX - 6, BY - 6, COLS * CELL + 12, ROWS * CELL + 12, 10, C.panel2)
          g.fillStyle = '#10131a'
          g.fillRect(BX, BY, COLS * CELL, ROWS * CELL)
          g.strokeStyle = 'rgba(255,255,255,0.04)'
          g.lineWidth = 1
          g.beginPath()
          for (let c = 1; c < COLS; c++) {
            g.moveTo(BX + c * CELL, BY)
            g.lineTo(BX + c * CELL, BY + ROWS * CELL)
          }
          for (let r = 1; r < ROWS; r++) {
            g.moveTo(BX, BY + r * CELL)
            g.lineTo(BX + COLS * CELL, BY + r * CELL)
          }
          g.stroke()
          strokeRR(g, BX - 6, BY - 6, COLS * CELL + 12, ROWS * CELL + 12, 10, C.line, 2)
          for (let r = 0; r < ROWS; r++)
            for (let c = 0; c < COLS; c++) {
              const v = board[r][c]
              if (v < 0) continue
              if (clearRows.includes(r)) {
                const f = Math.floor(clearT * 24) % 2 === 0
                drawCell(g, BX + c * CELL, BY + r * CELL, CELL, f ? '#ffffff' : TPIECES[v].color)
              } else drawCell(g, BX + c * CELL, BY + r * CELL, CELL, TPIECES[v].color)
            }
          if (cur && phase === 'play') {
            const gy = ghostY()
            for (let r = 0; r < cur.m.length; r++)
              for (let c = 0; c < cur.m.length; c++) {
                if (!cur.m[r][c]) continue
                if (gy + r >= 0) {
                  const x = BX + (cur.x + c) * CELL
                  const y = BY + (gy + r) * CELL
                  strokeRR(g, x + 2, y + 2, CELL - 4, CELL - 4, 4, TPIECES[cur.k].color, 1.5)
                }
              }
            for (let r = 0; r < cur.m.length; r++)
              for (let c = 0; c < cur.m.length; c++)
                if (cur.m[r][c] && cur.y + r >= 0) drawCell(g, BX + (cur.x + c) * CELL, BY + (cur.y + r) * CELL, CELL, TPIECES[cur.k].color)
          }
          drawParts(g, parts)
          // panneau latéral
          const px = 300
          fillRR(g, px, BY - 6, 160, 196, 12, C.panel2)
          strokeRR(g, px, BY - 6, 160, 196, 12, C.line, 2)
          txt(g, 'Suivant', px + 80, BY + 14, 16, C.dim, 'center', 700)
          for (let i = 0; i < 3; i++) if (queue[i] !== undefined) drawMini(g, queue[i], px + 80, BY + 56 + i * 52, i === 0 ? 20 : 15)
          fillRR(g, px, BY + 206, 160, 112, 12, C.panel2)
          strokeRR(g, px, BY + 206, 160, 112, 12, C.line, 2)
          txt(g, 'Lignes', px + 80, BY + 232, 16, C.dim, 'center', 700)
          txt(g, String(lines), px + 80, BY + 262, 30, C.text, 'center', 800)
          txt(g, `Prochain niveau : ${10 - (lines % 10)}`, px + 80, BY + 296, 14, C.dim, 'center', 600)
          if (labelT > 0) {
            g.globalAlpha = Math.min(1, labelT * 2)
            txt(g, label, px + 80, BY + 350, 24, C.yellow, 'center', 800)
            g.globalAlpha = 1
          }
          // boutons tactiles
          const active = new Set<string>()
          pressed.forEach((v) => active.add(v))
          for (const b of btns) {
            const on = active.has(b.id)
            fillRR(g, b.r.x, b.r.y, b.r.w, b.r.h, 14, on ? C.blue : C.panel3)
            strokeRR(g, b.r.x, b.r.y, b.r.w, b.r.h, 14, on ? C.blue : C.line, 2)
            drawBtnIcon(g, b.id, b.r.x + b.r.w / 2, b.r.y + 28, on)
            txt(g, b.label, b.r.x + b.r.w / 2, b.r.y + 58, 14, on ? '#0f1115' : C.dim, 'center', 700)
          }
          if (phase === 'ready')
            readyScreen(g, W, H, 'Tetris', ['Prêt ?', 'Flèches : bouger, haut : tourner', 'Espace : chute rapide'], t, 290)
          if (phase === 'over') {
            g.fillStyle = 'rgba(10,12,16,0.62)'
            g.fillRect(0, 0, W, H)
            txt(g, 'Pile pleine !', W / 2, H / 2 - 20, 38, C.red)
            txt(g, `${score} points`, W / 2, H / 2 + 24, 24, C.text)
          }
        },
      }
    })
  },
}

/* ====================================================================== */
/* DÉMINEUR                                                                */
/* ====================================================================== */
const MINE_NUM = ['', C.blue, C.green, C.red, C.purple, C.orange, C.cyan, C.text, C.dim]

export const minesGame: SoloGame = {
  id: 'mines',
  name: 'Démineur',
  icon: '💣',
  desc: 'Découvre toutes les cases sans mine le plus vite possible. Les chiffres indiquent les mines voisines. Grille 9x9, 12x12 ou 16x16 selon la difficulté. Score = temps en secondes (moins = mieux) ; une mine = défaite.',
  controls: 'Clic : creuser, clic droit ou appui long : drapeau, clic sur un chiffre : creuser autour ; flèches + Espace / F au clavier',
  kind: '2d',
  unit: 's',
  lowerIsBetter: true,
  maxScore: 3600,
  start(ctx) {
    const W = 480
    const H = 640
    return runGame(ctx, W, H, (st) => {
      const diff = ctx.difficulty
      const N = diff === 'facile' ? 9 : diff === 'difficile' ? 16 : 12
      const M = diff === 'facile' ? 10 : diff === 'difficile' ? 40 : 25
      const CELL = N === 9 ? 48 : N === 12 ? 37 : 28
      const BX = (W - N * CELL) / 2
      const BY = 78
      const SAFE = N * N - M
      const mine: boolean[] = Array(N * N).fill(false)
      const rev: boolean[] = Array(N * N).fill(false)
      const flag: boolean[] = Array(N * N).fill(false)
      const adj: number[] = Array(N * N).fill(0)
      let generated = false
      let phase: 'ready' | 'play' | 'won' | 'lost' = 'ready'
      let mode: 'dig' | 'flag' = 'dig'
      let t0 = 0
      let secs = 0
      let revealed = 0
      let boom = -1
      let t = 0
      let kbd = false
      const cur = { x: Math.floor(N / 2), y: Math.floor(N / 2) }
      let lp: { id: number; idx: number; t: number; fired: boolean } | null = null
      const parts: Part[] = []
      const btnDig: Rect = { x: 16, y: 566, w: 218, h: 52 }
      const btnFlag: Rect = { x: 246, y: 566, w: 218, h: 52 }

      const idxOf = (x: number, y: number) => y * N + x
      const neighbors = (i: number) => {
        const x = i % N
        const y = Math.floor(i / N)
        const out: number[] = []
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue
            const nx = x + dx
            const ny = y + dy
            if (nx >= 0 && ny >= 0 && nx < N && ny < N) out.push(idxOf(nx, ny))
          }
        return out
      }
      const generate = (first: number) => {
        const banned = new Set<number>([first, ...neighbors(first)])
        const cand: number[] = []
        for (let i = 0; i < N * N; i++) if (!banned.has(i)) cand.push(i)
        shuffle(st.rng, cand)
        for (let k = 0; k < M; k++) mine[cand[k]] = true
        for (let i = 0; i < N * N; i++) adj[i] = neighbors(i).filter((n) => mine[n]).length
        generated = true
      }
      const cellAt = (p: { x: number; y: number }) => {
        const cx = Math.floor((p.x - BX) / CELL)
        const cy = Math.floor((p.y - BY) / CELL)
        if (p.x < BX || p.y < BY || cx < 0 || cy < 0 || cx >= N || cy >= N) return -1
        return idxOf(cx, cy)
      }
      const flagsLeft = () => M - flag.filter(Boolean).length
      const lose = (i: number) => {
        phase = 'lost'
        boom = i
        st.shake(10)
        st.sfx.beep(110, 0.5, 'sawtooth', 0.09)
        const x = BX + (i % N) * CELL + CELL / 2
        const y = BY + Math.floor(i / N) * CELL + CELL / 2
        burst(parts, x, y, 30, C.orange, 260, 0.9, 4)
        burst(parts, x, y, 16, C.red, 200, 0.7, 4)
        st.end(3600, 'Boum !')
      }
      const win = () => {
        phase = 'won'
        secs = Math.max(1, Math.round(st.clock - t0))
        for (let i = 0; i < N * N; i++) if (mine[i]) flag[i] = true
        st.score(secs)
        st.sfx.beep(523, 0.12, 'triangle', 0.08)
        st.sfx.beep(659, 0.12, 'triangle', 0.08, 0.1)
        st.sfx.beep(784, 0.2, 'triangle', 0.08, 0.2)
        burst(parts, W / 2, BY + (N * CELL) / 2, 40, C.green, 300, 1, 4)
        st.end(secs, `${N}x${N} en ${secs} s`)
      }
      const reveal = (start: number) => {
        if (flag[start] || rev[start]) return
        if (!generated) {
          generate(start)
          t0 = st.clock
        }
        if (mine[start]) {
          lose(start)
          return
        }
        const stack = [start]
        while (stack.length) {
          const i = stack.pop() as number
          if (rev[i] || flag[i]) continue
          rev[i] = true
          revealed++
          if (adj[i] === 0) for (const n of neighbors(i)) if (!rev[n] && !flag[n] && !mine[n]) stack.push(n)
        }
        st.sfx.beep(420 + Math.min(adj[start], 6) * 40, 0.04, 'triangle', 0.04)
        if (revealed >= SAFE) win()
      }
      const chord = (i: number) => {
        if (!rev[i] || adj[i] === 0) return
        const ns = neighbors(i)
        if (ns.filter((n) => flag[n]).length !== adj[i]) return
        for (const n of ns) {
          if (phase !== 'play') break
          if (!rev[n] && !flag[n]) reveal(n)
        }
      }
      const toggleFlag = (i: number) => {
        if (phase !== 'play' || rev[i]) return
        flag[i] = !flag[i]
        st.sfx.beep(flag[i] ? 600 : 400, 0.04, 'square', 0.03)
      }
      const dig = (i: number) => {
        if (phase !== 'play') return
        if (rev[i]) chord(i)
        else reveal(i)
      }
      const begin = () => {
        if (phase === 'ready') phase = 'play'
      }

      return {
        key(e, down) {
          if (!down) return false
          if (phase === 'ready') {
            if (isStartKey(e)) begin()
            return e.key === ' ' || e.key.startsWith('Arrow')
          }
          if (phase !== 'play') return false
          const k = e.key.toLowerCase()
          let mv = false
          if (k === 'arrowleft' || k === 'q' || k === 'a') {
            cur.x = Math.max(0, cur.x - 1)
            mv = true
          } else if (k === 'arrowright' || k === 'd') {
            cur.x = Math.min(N - 1, cur.x + 1)
            mv = true
          } else if (k === 'arrowup' || k === 'z' || k === 'w') {
            cur.y = Math.max(0, cur.y - 1)
            mv = true
          } else if (k === 'arrowdown' || k === 's') {
            cur.y = Math.min(N - 1, cur.y + 1)
            mv = true
          }
          if (mv) {
            kbd = true
            return true
          }
          if (k === ' ' || k === 'enter') {
            kbd = true
            if (mode === 'flag') toggleFlag(idxOf(cur.x, cur.y))
            else dig(idxOf(cur.x, cur.y))
            return true
          }
          if (k === 'f' || k === 'x') {
            kbd = true
            toggleFlag(idxOf(cur.x, cur.y))
            return true
          }
          return false
        },
        pointer(kind, p, e) {
          if (kind === 'down') {
            if (phase === 'ready') {
              begin()
              return
            }
            if (phase !== 'play') return
            kbd = false
            if (hit(p, btnDig)) {
              mode = 'dig'
              return
            }
            if (hit(p, btnFlag)) {
              mode = 'flag'
              return
            }
            const i = cellAt(p)
            if (i < 0 || e.button === 1) return
            if (e.button === 2) {
              toggleFlag(i)
              return
            }
            lp = { id: e.pointerId, idx: i, t: 0, fired: false }
          } else if (kind === 'move') {
            if (lp && lp.id === e.pointerId && cellAt(p) !== lp.idx) lp = null
          } else if (kind === 'up') {
            if (lp && lp.id === e.pointerId) {
              const l = lp
              lp = null
              if (!l.fired && phase === 'play' && cellAt(p) === l.idx) {
                if (mode === 'flag') toggleFlag(l.idx)
                else dig(l.idx)
              }
            }
          }
        },
        update(dt) {
          t += dt
          stepParts(parts, dt, 200)
          if (phase === 'play') {
            if (generated) {
              secs = Math.floor(st.clock - t0)
              st.score(secs)
            }
            if (lp && !lp.fired) {
              lp.t += dt
              if (lp.t >= 0.42) {
                lp.fired = true
                toggleFlag(lp.idx)
                try {
                  if (navigator.vibrate) navigator.vibrate(18)
                } catch {
                  /* rien */
                }
              }
            }
          }
        },
        draw(g) {
          backdrop(g, W, H, C.orange)
          hud(g, W, `Mines ${flagsLeft()}`, `${N} x ${N}`, `Temps ${secs} s`, 28)
          fillRR(g, BX - 6, BY - 6, N * CELL + 12, N * CELL + 12, 12, C.panel2)
          const over = phase === 'lost' || phase === 'won'
          for (let i = 0; i < N * N; i++) {
            const x = BX + (i % N) * CELL
            const y = BY + Math.floor(i / N) * CELL
            const pad = 1
            if (rev[i]) {
              fillRR(g, x + pad, y + pad, CELL - pad * 2, CELL - pad * 2, 4, '#10131a')
              if (adj[i] > 0) txt(g, String(adj[i]), x + CELL / 2, y + CELL / 2 + 1, Math.round(CELL * 0.55), MINE_NUM[adj[i]], 'center', 800)
            } else {
              const showMine = phase === 'lost' && mine[i] && !flag[i]
              const base = i === boom ? C.red : showMine ? '#3a2226' : C.panel3
              fillRR(g, x + pad, y + pad, CELL - pad * 2, CELL - pad * 2, 4, base)
              if (!showMine && i !== boom) {
                g.fillStyle = 'rgba(255,255,255,0.12)'
                g.fillRect(x + 5, y + 3, CELL - 10, 2)
              }
              if (showMine || i === boom) {
                const cx = x + CELL / 2
                const cy = y + CELL / 2
                const rr = CELL * 0.22
                g.strokeStyle = '#e8ecf3'
                g.lineWidth = 2
                g.beginPath()
                for (let a = 0; a < 4; a++) {
                  const an = (a * Math.PI) / 4
                  g.moveTo(cx - Math.cos(an) * rr * 1.7, cy - Math.sin(an) * rr * 1.7)
                  g.lineTo(cx + Math.cos(an) * rr * 1.7, cy + Math.sin(an) * rr * 1.7)
                }
                g.stroke()
                circle(g, cx, cy, rr, '#e8ecf3')
                circle(g, cx - rr * 0.3, cy - rr * 0.3, rr * 0.3, '#10131a')
              }
              if (flag[i]) {
                const cx = x + CELL / 2
                const cy = y + CELL / 2
                const s = CELL * 0.32
                g.fillStyle = C.text
                g.fillRect(cx - 1.5, cy - s, 3, s * 2.1)
                g.fillRect(cx - s * 0.7, cy + s * 0.95, s * 1.4, 3)
                g.beginPath()
                g.moveTo(cx + 1.5, cy - s)
                g.lineTo(cx + s * 1.15, cy - s * 0.35)
                g.lineTo(cx + 1.5, cy + s * 0.3)
                g.closePath()
                g.fillStyle = phase === 'lost' && !mine[i] ? C.orange : C.red
                g.fill()
                if (phase === 'lost' && !mine[i]) {
                  g.strokeStyle = C.red
                  g.lineWidth = 3
                  g.beginPath()
                  g.moveTo(x + 6, y + 6)
                  g.lineTo(x + CELL - 6, y + CELL - 6)
                  g.moveTo(x + CELL - 6, y + 6)
                  g.lineTo(x + 6, y + CELL - 6)
                  g.stroke()
                }
              }
            }
          }
          if (kbd && phase === 'play') strokeRR(g, BX + cur.x * CELL, BY + cur.y * CELL, CELL, CELL, 5, C.yellow, 3)
          if (lp && !lp.fired && lp.t > 0.1) {
            const x = BX + (lp.idx % N) * CELL
            const y = BY + Math.floor(lp.idx / N) * CELL
            g.fillStyle = 'rgba(255,209,102,0.35)'
            g.fillRect(x + 2, y + CELL - 6, (CELL - 4) * Math.min(1, lp.t / 0.42), 4)
          }
          drawParts(g, parts)
          // sélecteur de mode (tactile)
          button(g, btnDig, 'Creuser', C.blue, mode === 'dig', 18)
          button(g, btnFlag, 'Drapeau', C.red, mode === 'flag', 18)
          if (phase === 'ready')
            readyScreen(g, W, H, 'Démineur', ['Prêt ?', 'Premier clic toujours sûr', 'Clic droit ou appui long : drapeau'], t, 320)
          if (over) {
            g.fillStyle = 'rgba(10,12,16,0.38)'
            g.fillRect(0, 0, W, 56)
            txt(g, phase === 'won' ? `Gagné en ${secs} s !` : 'Boum !', W / 2, 36, 28, phase === 'won' ? C.green : C.red, 'center', 800)
          }
        },
      }
    })
  },
}

/* ====================================================================== */
/* SIMON                                                                   */
/* ====================================================================== */
export const simonGame: SoloGame = {
  id: 'simon',
  name: 'Simon',
  icon: '🎛️',
  desc: 'Mémorise la suite de couleurs et sons, puis reproduis-la. Elle s\'allonge d\'une note à chaque manche et s\'accélère. Score = longueur de la plus longue suite reproduite.',
  controls: 'Clic / toucher sur les couleurs, ou touches 1 2 / 3 4',
  kind: '2d',
  unit: 'notes',
  maxScore: 80,
  start(ctx) {
    const W = 480
    const H = 640
    return runGame(ctx, W, H, (st) => {
      const diff = ctx.difficulty
      const baseOn = diff === 'facile' ? 0.7 : diff === 'difficile' ? 0.42 : 0.55
      const MAXLEN = 80
      const cx = W / 2
      const cy = 340
      const RO = 196
      const RI = 66
      const PADS = [
        { col: C.green, dark: '#1d4a38', f: 415, a0: Math.PI, a1: Math.PI * 1.5, ox: -1, oy: -1 },
        { col: C.red, dark: '#5a2830', f: 310, a0: Math.PI * 1.5, a1: Math.PI * 2, ox: 1, oy: -1 },
        { col: C.yellow, dark: '#5a4a24', f: 252, a0: Math.PI * 0.5, a1: Math.PI, ox: -1, oy: 1 },
        { col: C.blue, dark: '#243a6a', f: 209, a0: 0, a1: Math.PI * 0.5, ox: 1, oy: 1 },
      ]
      const seq: number[] = []
      for (let i = 0; i < MAXLEN; i++) seq.push(Math.floor(st.rng() * 4))
      let phase: 'ready' | 'wait' | 'show' | 'input' | 'between' | 'over' = 'ready'
      let n = 0
      let best = 0
      let showT = 0
      let inIdx = 0
      let lit = -1
      let litT = 0
      let phaseT = 0
      let lastShown = -1
      let msg = ''
      let t = 0
      const parts: Part[] = []

      const onDur = () => Math.max(0.17, baseOn - (n - 1) * 0.011)
      const gapDur = () => onDur() * 0.45
      const light = (i: number, dur: number) => {
        lit = i
        litT = dur
        st.sfx.beep(PADS[i].f, Math.max(0.12, dur * 0.95), 'sine', 0.16)
      }
      const nextRound = () => {
        n++
        phase = 'wait'
        phaseT = 0.7
        inIdx = 0
        lastShown = -1
        showT = 0
      }
      const padAt = (p: { x: number; y: number }) => {
        const dx = p.x - cx
        const dy = p.y - cy
        const r = Math.hypot(dx, dy)
        if (r < RI || r > RO + 8) return -1
        return dx < 0 ? (dy < 0 ? 0 : 2) : dy < 0 ? 1 : 3
      }
      const press = (i: number) => {
        if (phase !== 'input') return
        light(i, 0.28)
        if (seq[inIdx] === i) {
          inIdx++
          if (inIdx >= n) {
            best = n
            st.score(best)
            burst(parts, cx, cy, 14, PADS[i].col, 200, 0.6, 3)
            if (n >= MAXLEN) {
              phase = 'over'
              msg = 'Mémoire parfaite !'
              st.end(best, `${best} notes`)
            } else {
              phase = 'between'
              phaseT = 0.9
              msg = 'Bien !'
              st.sfx.beep(660, 0.1, 'triangle', 0.07, 0.3)
            }
          }
        } else {
          phase = 'over'
          msg = 'Raté !'
          st.shake(7)
          st.sfx.beep(110, 0.55, 'sawtooth', 0.09, 0.05)
          st.end(best, `Erreur à la note ${inIdx + 1}`)
        }
      }
      const begin = () => {
        if (phase === 'ready') nextRound()
      }

      return {
        key(e, down) {
          if (!down || e.repeat) return false
          if (phase === 'ready') {
            if (isStartKey(e)) begin()
            return e.key === ' ' || e.key.startsWith('Arrow')
          }
          const k = e.key
          if (k >= '1' && k <= '4') {
            press(Number(k) - 1)
            return true
          }
          return k === ' ' || k.startsWith('Arrow')
        },
        pointer(kind, p) {
          if (kind !== 'down') return
          if (phase === 'ready') {
            begin()
            return
          }
          const i = padAt(p)
          if (i >= 0) press(i)
        },
        update(dt) {
          t += dt
          stepParts(parts, dt)
          if (litT > 0) {
            litT -= dt
            if (litT <= 0) lit = -1
          }
          if (phase === 'wait' || phase === 'between') {
            phaseT -= dt
            if (phaseT <= 0) {
              if (phase === 'between') nextRound()
              else {
                phase = 'show'
                showT = 0
                lastShown = -1
              }
            }
          } else if (phase === 'show') {
            showT += dt
            const per = onDur() + gapDur()
            const idx = Math.floor(showT / per)
            if (idx >= n) {
              phase = 'input'
              inIdx = 0
              lit = -1
              return
            }
            if (idx !== lastShown) {
              lastShown = idx
              light(seq[idx], onDur())
            }
          }
        },
        draw(g) {
          backdrop(g, W, H, C.purple)
          hud(g, W, `Manche ${Math.max(n, 1)}`, '', `Record ${best}`, 28)
          const status =
            phase === 'show' || phase === 'wait' ? 'Regarde bien...' : phase === 'input' ? `À toi ! ${inIdx} / ${n}` : phase === 'between' ? msg : phase === 'over' ? msg : ''
          if (status) txt(g, status, W / 2, 84, 24, phase === 'over' && msg === 'Raté !' ? C.red : phase === 'input' ? C.yellow : C.text, 'center', 800)
          // pastilles de progression
          if (phase === 'input' && n <= 24) {
            const sz = 10
            const gap = 6
            const tw = n * sz + (n - 1) * gap
            for (let i = 0; i < n; i++) circle(g, W / 2 - tw / 2 + sz / 2 + i * (sz + gap), 116, sz / 2, i < inIdx ? C.green : C.line)
          }
          PADS.forEach((p, i) => {
            const on = lit === i
            const ox = p.ox * 4.5
            const oy = p.oy * 4.5
            g.beginPath()
            g.arc(cx + ox, cy + oy, RO, p.a0, p.a1)
            g.arc(cx + ox, cy + oy, RI, p.a1, p.a0, true)
            g.closePath()
            if (on) glow(g, p.col, st.reduced ? 0 : 36)
            g.fillStyle = on ? p.col : p.dark
            g.fill()
            noGlow(g)
            g.lineWidth = 3
            g.strokeStyle = on ? '#ffffff' : p.col
            g.globalAlpha = on ? 0.9 : 0.35
            g.stroke()
            g.globalAlpha = 1
            const mid = (p.a0 + p.a1) / 2
            const lr = (RO + RI) / 2 + 6
            txt(g, String(i + 1), cx + ox + Math.cos(mid) * lr, cy + oy + Math.sin(mid) * lr, 22, on ? '#0f1115' : p.col, 'center', 800)
          })
          circle(g, cx, cy, RI - 6, '#10131a')
          g.beginPath()
          g.arc(cx, cy, RI - 6, 0, Math.PI * 2)
          g.strokeStyle = C.line
          g.lineWidth = 3
          g.stroke()
          txt(g, 'Notes', cx, cy - 18, 14, C.dim, 'center', 700)
          txt(g, String(best), cx, cy + 12, 32, C.text, 'center', 800)
          drawParts(g, parts)
          if (phase === 'ready') readyScreen(g, W, H, 'Simon', ['Prêt ?', 'Retiens la suite, puis répète-la'], t, 330)
          if (phase === 'over') txt(g, `${best} note${best > 1 ? 's' : ''} !`, W / 2, 590, 28, C.text, 'center', 800)
        },
      }
    })
  },
}

/* ====================================================================== */
/* TAUPES                                                                  */
/* ====================================================================== */
export const taupesGame: SoloGame = {
  id: 'taupes',
  name: 'Taupes',
  icon: '🔨',
  desc: 'Tape les taupes qui sortent de leurs trous avant qu\'elles ne replongent. 30 secondes, de plus en plus vite. Score = nombre de taupes touchées.',
  controls: 'Clic / toucher sur les taupes, ou touches 1 à 9 (disposition du pavé numérique)',
  kind: '2d',
  unit: 'taupes',
  maxScore: 60,
  start(ctx) {
    const W = 480
    const H = 640
    return runGame(ctx, W, H, (st) => {
      const diff = ctx.difficulty
      const DUR = 30
      const iv0 = diff === 'facile' ? 1.0 : diff === 'difficile' ? 0.66 : 0.82
      const iv1 = diff === 'facile' ? 0.6 : diff === 'difficile' ? 0.34 : 0.45
      const life0 = diff === 'facile' ? 1.4 : diff === 'difficile' ? 0.95 : 1.15
      const life1 = diff === 'facile' ? 0.85 : diff === 'difficile' ? 0.5 : 0.65
      type Hole = { x: number; y: number; state: 'idle' | 'up' | 'hit'; age: number; life: number; seed: number }
      const holes: Hole[] = []
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++) holes.push({ x: 80 + c * 160, y: 238 + r * 150, state: 'idle', age: 0, life: 1, seed: r * 3 + c })
      let phase: 'ready' | 'play' | 'over' = 'ready'
      let hits = 0
      let playT = 0
      let spawnT = 0.5
      let t = 0
      const parts: Part[] = []
      const stars: { x: number; y: number; t: number }[] = []

      const prog = () => clamp(playT / DUR, 0, 1)
      const riseOf = (h: Hole) => {
        if (h.state === 'idle') return 0
        if (h.state === 'hit') return Math.max(0, 1 - h.age / 0.22) * 0.85
        const up = easeOut(h.age / 0.14)
        const down = clamp((h.life - h.age) / 0.16, 0, 1)
        return Math.min(up, down)
      }
      const doHit = (h: Hole) => {
        h.state = 'hit'
        h.age = 0
        hits++
        st.score(hits)
        st.sfx.beep(520 + Math.min(hits, 40) * 8, 0.07, 'square', 0.06)
        burst(parts, h.x, h.y - 50, 12, '#c8a27a', 170, 0.45, 4)
        stars.push({ x: h.x, y: h.y - 100, t: 0.5 })
      }
      const tapHole = (i: number) => {
        if (phase !== 'play') return
        const h = holes[i]
        if (h.state === 'up' && riseOf(h) > 0.25) doHit(h)
      }
      const begin = () => {
        if (phase === 'ready') phase = 'play'
      }

      return {
        key(e, down) {
          if (!down || e.repeat) return false
          if (phase === 'ready') {
            if (isStartKey(e)) begin()
            return e.key === ' ' || e.key.startsWith('Arrow')
          }
          if (e.key >= '1' && e.key <= '9') {
            const n = Number(e.key) - 1
            tapHole((2 - Math.floor(n / 3)) * 3 + (n % 3))
            return true
          }
          return e.key === ' ' || e.key.startsWith('Arrow')
        },
        pointer(kind, p) {
          if (kind !== 'down') return
          if (phase === 'ready') {
            begin()
            return
          }
          if (phase !== 'play') return
          let best = -1
          let bd = 1e9
          holes.forEach((h, i) => {
            const rise = riseOf(h)
            const top = h.y - 14 - 96 * Math.max(rise, 0.25)
            if (p.x >= h.x - 56 && p.x <= h.x + 56 && p.y >= top && p.y <= h.y + 26) {
              const d = Math.hypot(p.x - h.x, p.y - (h.y - 40))
              if (d < bd) {
                bd = d
                best = i
              }
            }
          })
          if (best >= 0) tapHole(best)
        },
        update(dt) {
          t += dt
          stepParts(parts, dt, 300)
          for (let i = stars.length - 1; i >= 0; i--) {
            stars[i].t -= dt
            if (stars[i].t <= 0) stars.splice(i, 1)
          }
          for (const h of holes) {
            if (h.state === 'idle') continue
            h.age += dt
            if (h.state === 'hit' && h.age > 0.25) h.state = 'idle'
            else if (h.state === 'up' && h.age >= h.life) h.state = 'idle'
          }
          if (phase !== 'play') return
          playT += dt
          if (playT >= DUR) {
            phase = 'over'
            st.sfx.beep(330, 0.3, 'triangle', 0.08)
            st.end(hits, `${hits} taupe${hits > 1 ? 's' : ''}`)
            return
          }
          spawnT -= dt
          if (spawnT <= 0) {
            const pr = prog()
            spawnT = lerp(iv0, iv1, pr) * (0.75 + st.rng() * 0.5)
            const upCount = holes.filter((h) => h.state === 'up').length
            const maxUp = pr > 0.55 ? 3 : 2
            if (upCount < maxUp) {
              const idle = holes.filter((h) => h.state === 'idle')
              if (idle.length) {
                const h = idle[Math.floor(st.rng() * idle.length)]
                h.state = 'up'
                h.age = 0
                h.life = lerp(life0, life1, pr) * (0.85 + st.rng() * 0.3)
              }
            }
          }
        },
        draw(g) {
          backdrop(g, W, H, C.green)
          const left = Math.max(0, DUR - playT)
          hud(g, W, `Touchées ${hits}`, '', `${Math.ceil(left)} s`, 28)
          // barre de temps
          fillRR(g, 16, 52, W - 32, 10, 5, C.panel3)
          if (left > 0) fillRR(g, 16, 52, Math.max(10, (W - 32) * (left / DUR)), 10, 5, left < 6 ? C.red : C.green)
          // herbe
          const gr = g.createLinearGradient(0, 100, 0, H)
          gr.addColorStop(0, '#16261b')
          gr.addColorStop(1, '#10181a')
          g.fillStyle = gr
          g.fillRect(0, 100, W, H - 100)
          for (const h of holes) {
            // monticule + trou
            g.fillStyle = '#2b2118'
            g.beginPath()
            g.ellipse(h.x, h.y + 8, 68, 28, 0, 0, Math.PI * 2)
            g.fill()
            g.fillStyle = '#0a0705'
            g.beginPath()
            g.ellipse(h.x, h.y, 56, 20, 0, 0, Math.PI * 2)
            g.fill()
            const rise = riseOf(h)
            if (rise > 0.01) {
              g.save()
              g.beginPath()
              g.rect(h.x - 80, h.y - 160, 160, 160)
              g.clip()
              const my = h.y + 30 - rise * 104
              // corps
              fillRR(g, h.x - 38, my - 8, 76, 100, 36, '#8d6e63')
              fillRR(g, h.x - 22, my + 30, 44, 50, 20, '#b89580')
              // oreilles
              circle(g, h.x - 30, my - 4, 9, '#6d4c41')
              circle(g, h.x + 30, my - 4, 9, '#6d4c41')
              // yeux
              if (h.state === 'hit') {
                g.strokeStyle = '#1a1208'
                g.lineWidth = 3
                for (const sx of [-14, 14]) {
                  g.beginPath()
                  g.moveTo(h.x + sx - 5, my + 10 - 5)
                  g.lineTo(h.x + sx + 5, my + 10 + 5)
                  g.moveTo(h.x + sx + 5, my + 10 - 5)
                  g.lineTo(h.x + sx - 5, my + 10 + 5)
                  g.stroke()
                }
              } else {
                circle(g, h.x - 14, my + 10, 5.5, '#1a1208')
                circle(g, h.x + 14, my + 10, 5.5, '#1a1208')
                circle(g, h.x - 12.5, my + 8.5, 1.8, '#fff')
                circle(g, h.x + 15.5, my + 8.5, 1.8, '#fff')
              }
              // nez + dents
              circle(g, h.x, my + 24, 7, C.pink)
              fillRR(g, h.x - 7, my + 33, 6, 9, 2, '#f4efe6')
              fillRR(g, h.x + 1, my + 33, 6, 9, 2, '#f4efe6')
              g.restore()
            }
            // bord avant du trou
            g.fillStyle = '#3a2d20'
            g.beginPath()
            g.ellipse(h.x, h.y + 4, 62, 22, 0, 0, Math.PI)
            g.fill()
            g.strokeStyle = '#4a3a29'
            g.lineWidth = 2
            g.beginPath()
            g.ellipse(h.x, h.y + 4, 62, 22, 0, 0, Math.PI)
            g.stroke()
            txt(g, String((2 - Math.floor(h.seed / 3)) * 3 + (h.seed % 3) + 1), h.x, h.y + 46, 14, 'rgba(232,236,243,0.22)', 'center', 700)
          }
          for (const s of stars) {
            g.globalAlpha = clamp(s.t * 2, 0, 1)
            txt(g, '+1', s.x, s.y - (0.5 - s.t) * 50, 24, C.yellow, 'center', 800)
            g.globalAlpha = 1
          }
          drawParts(g, parts)
          if (phase === 'ready') readyScreen(g, W, H, 'Taupes', ['30 secondes', 'Tape les taupes avant qu\'elles replongent'], t, 330)
          if (phase === 'over') {
            g.fillStyle = 'rgba(10,12,16,0.6)'
            g.fillRect(0, 0, W, H)
            txt(g, 'Temps écoulé !', W / 2, H / 2 - 12, 38, C.yellow)
            txt(g, `${hits} taupe${hits > 1 ? 's' : ''} touchée${hits > 1 ? 's' : ''}`, W / 2, H / 2 + 30, 22, C.text)
          }
        },
      }
    })
  },
}

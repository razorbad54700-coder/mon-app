// Serpent, 2048, Pong
import type { SoloGame } from './types'
import {
  C, backdrop, burst, circle, clamp, drawParts, easeBack, easeOut, fillRR, glow, hud, noGlow, readyScreen, rrect,
  runGame, stepParts, strokeRR, txt, button, hit, type Part, type Pt,
} from './kit'

/* ====================================================================== */
/* 1. SERPENT                                                              */
/* ====================================================================== */
export const snakeGame: SoloGame = {
  id: 'snake',
  name: 'Serpent',
  icon: '🐍',
  desc: 'Mange un maximum de pommes sans toucher les murs ni ta queue. La difficulté règle la vitesse. Score = nombre de pommes.',
  controls: 'Flèches ou ZQSD / glisse le doigt pour tourner',
  kind: '2d',
  unit: 'pommes',
  maxScore: 253,
  start(ctx) {
    const W = 480
    const H = 560
    return runGame(ctx, W, H, (st) => {
      const COLS = 16
      const ROWS = 16
      const CELL = 28
      const BX = 16
      const BY = 84
      const base = ctx.difficulty === 'facile' ? 0.16 : ctx.difficulty === 'difficile' ? 0.075 : 0.11
      type P = { x: number; y: number }
      let snake: P[] = []
      let dir: P = { x: 1, y: 0 }
      let queue: P[] = []
      let apple: P = { x: 12, y: 8 }
      let phase: 'ready' | 'play' | 'dead' = 'ready'
      let acc = 0
      let apples = 0
      let t = 0
      let eatPulse = 0
      const parts: Part[] = []
      let sw: Pt | null = null
      let swId = -1

      const reset = () => {
        snake = [{ x: 4, y: 8 }, { x: 3, y: 8 }, { x: 2, y: 8 }]
        dir = { x: 1, y: 0 }
        queue = []
        apples = 0
        acc = 0
        placeApple()
      }
      const placeApple = () => {
        const free: P[] = []
        for (let y = 0; y < ROWS; y++)
          for (let x = 0; x < COLS; x++) if (!snake.some((s) => s.x === x && s.y === y)) free.push({ x, y })
        if (!free.length) {
          st.end(apples, 'Plateau rempli !')
          phase = 'dead'
          return
        }
        apple = free[Math.floor(st.rng() * free.length)]
      }
      const turn = (dx: number, dy: number) => {
        const ref = queue.length ? queue[queue.length - 1] : dir
        if ((ref.x === dx && ref.y === dy) || (ref.x === -dx && ref.y === -dy)) return
        if (queue.length < 2) queue.push({ x: dx, y: dy })
      }
      const begin = () => {
        if (phase === 'ready') phase = 'play'
      }
      reset()

      const step = () => {
        if (queue.length) dir = queue.shift() as P
        const h = snake[0]
        const nx = h.x + dir.x
        const ny = h.y + dir.y
        const grow = nx === apple.x && ny === apple.y
        const body = grow ? snake : snake.slice(0, -1)
        if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS || body.some((s) => s.x === nx && s.y === ny)) {
          phase = 'dead'
          st.shake(8)
          burst(parts, BX + h.x * CELL + CELL / 2, BY + h.y * CELL + CELL / 2, 26, C.red, 220, 0.8, 4)
          st.end(apples, `${snake.length} segments`)
          return
        }
        snake.unshift({ x: nx, y: ny })
        if (grow) {
          apples++
          eatPulse = 1
          st.score(apples)
          burst(parts, BX + nx * CELL + CELL / 2, BY + ny * CELL + CELL / 2, 14, C.red, 150, 0.5)
          placeApple()
        } else snake.pop()
      }

      return {
        key(e, down) {
          if (!down) return false
          const k = e.key.toLowerCase()
          let d: P | null = null
          if (k === 'arrowup' || k === 'w' || k === 'z') d = { x: 0, y: -1 }
          else if (k === 'arrowdown' || k === 's') d = { x: 0, y: 1 }
          else if (k === 'arrowleft' || k === 'a' || k === 'q') d = { x: -1, y: 0 }
          else if (k === 'arrowright' || k === 'd') d = { x: 1, y: 0 }
          else if (k === ' ' || k === 'enter') {
            begin()
            return true
          }
          if (!d) return false
          if (phase === 'ready') {
            if (d.x === -1) d = { x: 0, y: -1 }
            begin()
          }
          turn(d.x, d.y)
          return true
        },
        pointer(kind, p, e) {
          if (kind === 'down') {
            sw = p
            swId = e.pointerId
            begin()
          } else if (kind === 'move' && sw && e.pointerId === swId) {
            const dx = p.x - sw.x
            const dy = p.y - sw.y
            if (Math.hypot(dx, dy) > 22) {
              if (Math.abs(dx) > Math.abs(dy)) turn(dx > 0 ? 1 : -1, 0)
              else turn(0, dy > 0 ? 1 : -1)
              sw = p
            }
          } else if (kind === 'up') sw = null
        },
        update(dt) {
          t += dt
          eatPulse = Math.max(0, eatPulse - dt * 4)
          stepParts(parts, dt)
          if (phase !== 'play') return
          const iv = Math.max(base * 0.6, base - apples * 0.0018)
          acc += dt
          while (acc >= iv && phase === 'play') {
            acc -= iv
            step()
          }
        },
        draw(g) {
          backdrop(g, W, H, C.green)
          hud(g, W, `Pommes ${apples}`, '', `Taille ${snake.length}`, 44)
          // plateau
          fillRR(g, BX - 6, BY - 6, COLS * CELL + 12, ROWS * CELL + 12, 14, C.panel2)
          for (let y = 0; y < ROWS; y++)
            for (let x = 0; x < COLS; x++) {
              g.fillStyle = (x + y) % 2 ? '#171b22' : '#1a1f27'
              g.fillRect(BX + x * CELL, BY + y * CELL, CELL, CELL)
            }
          strokeRR(g, BX - 6, BY - 6, COLS * CELL + 12, ROWS * CELL + 12, 14, C.line, 2)
          // pomme
          const ax = BX + apple.x * CELL + CELL / 2
          const ay = BY + apple.y * CELL + CELL / 2
          const pr = CELL * 0.36 * (1 + 0.08 * Math.sin(t * 6) + eatPulse * 0.2)
          glow(g, C.red, 14)
          circle(g, ax, ay, pr, C.red)
          noGlow(g)
          circle(g, ax - pr * 0.3, ay - pr * 0.3, pr * 0.28, 'rgba(255,255,255,0.45)')
          g.fillStyle = C.green
          g.fillRect(ax - 1, ay - pr - 6, 3, 7)
          // serpent
          for (let i = snake.length - 1; i >= 0; i--) {
            const s = snake[i]
            const k = 1 - i / Math.max(snake.length, 6)
            const x = BX + s.x * CELL
            const y = BY + s.y * CELL
            const col = i === 0 ? '#7dffc0' : `rgb(${Math.round(40 + 40 * k)},${Math.round(160 + 70 * k)},${Math.round(110 + 40 * k)})`
            fillRR(g, x + 2, y + 2, CELL - 4, CELL - 4, i === 0 ? 10 : 8, col)
          }
          const hd = snake[0]
          if (hd) {
            const hx = BX + hd.x * CELL + CELL / 2
            const hy = BY + hd.y * CELL + CELL / 2
            const px = -dir.y
            const py = dir.x
            for (const sgn of [-1, 1]) {
              circle(g, hx + dir.x * 5 + px * sgn * 6, hy + dir.y * 5 + py * sgn * 6, 3.4, '#0f1115')
              circle(g, hx + dir.x * 6 + px * sgn * 6, hy + dir.y * 6 + py * sgn * 6, 1.2, '#fff')
            }
          }
          drawParts(g, parts)
          if (phase === 'ready')
            readyScreen(g, W, H, 'Serpent', ['Prêt ?', 'Glisse ou utilise les flèches pour tourner'], t, BY + (ROWS * CELL) / 2)
          if (phase === 'dead') {
            g.fillStyle = 'rgba(10,12,16,0.5)'
            g.fillRect(0, 0, W, H)
            txt(g, 'Perdu !', W / 2, H / 2 - 12, 40, C.red)
            txt(g, `${apples} pomme${apples > 1 ? 's' : ''}`, W / 2, H / 2 + 30, 22, C.text)
          }
        },
      }
    })
  },
}

/* ====================================================================== */
/* 2. 2048                                                                 */
/* ====================================================================== */
const T2048: Record<number, [string, string]> = {
  2: ['#2c3342', '#e8ecf3'],
  4: ['#38425a', '#e8ecf3'],
  8: ['#ff9f5a', '#1a1208'],
  16: ['#ff8a3d', '#1a1208'],
  32: ['#ff6a4d', '#fff'],
  64: ['#ff4d5e', '#fff'],
  128: ['#ffd166', '#241a00'],
  256: ['#ffc233', '#241a00'],
  512: ['#9be564', '#10230a'],
  1024: ['#3ddc97', '#04281a'],
  2048: ['#5b8cff', '#fff'],
  4096: ['#b388ff', '#fff'],
  8192: ['#ff6fb1', '#fff'],
}
export const g2048Game: SoloGame = {
  id: 'g2048',
  name: '2048',
  icon: '🔢',
  desc: 'Fais glisser les tuiles et fusionne les identiques pour atteindre 2048 (et au-delà). Score = points de fusion. Tu peux terminer quand tu veux.',
  controls: 'Flèches ou ZQSD / glisse sur la grille',
  kind: '2d',
  unit: 'pts',
  maxScore: 4000000,
  start(ctx) {
    const W = 480
    const H = 640
    return runGame(
      ctx,
      W,
      H,
      (st) => {
        const N = 4
        const GAP = 12
        const CELL = 100
        const BX = 10
        const BY = 150
        const SLIDE = 0.1
        let grid: number[][] = Array.from({ length: N }, () => Array(N).fill(0))
        let score = 0
        let moves = 0
        let over = false
        let won = false
        let wonBanner = 0
        let animT = 99
        let popT = 99
        type Anim = { fr: number; fc: number; tr: number; tc: number; v: number }
        let anims: Anim[] = []
        let fresh = new Set<string>()
        let merged = new Set<string>()
        let swipe: Pt | null = null
        let t = 0
        const endBtn = { x: 340, y: 92, w: 130, h: 38 }

        const spawn = () => {
          const free: [number, number][] = []
          for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!grid[r][c]) free.push([r, c])
          if (!free.length) return
          const [r, c] = free[Math.floor(st.rng() * free.length)]
          grid[r][c] = st.rng() < 0.9 ? 2 : 4
          fresh.add(`${r},${c}`)
        }
        const canMove = () => {
          for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++) {
              if (!grid[r][c]) return true
              if (c + 1 < N && grid[r][c] === grid[r][c + 1]) return true
              if (r + 1 < N && grid[r][c] === grid[r + 1][c]) return true
            }
          return false
        }
        spawn()
        spawn()
        fresh = new Set()

        const move = (dr: number, dc: number) => {
          if (over || st.over) return
          const ng: number[][] = Array.from({ length: N }, () => Array(N).fill(0))
          const na: Anim[] = []
          const nm = new Set<string>()
          let gained = 0
          let moved = false
          for (let i = 0; i < N; i++) {
            // coordonnées de la ligne, du côté vers lequel on glisse vers l'autre
            const line: [number, number][] = []
            for (let j = 0; j < N; j++) {
              if (dc !== 0) line.push([i, dc < 0 ? j : N - 1 - j])
              else line.push([dr < 0 ? j : N - 1 - j, i])
            }
            const tiles = line.filter(([r, c]) => grid[r][c] > 0)
            let k = 0
            let w = 0
            while (k < tiles.length) {
              const [r, c] = tiles[k]
              const [tr, tc] = line[w]
              const v = grid[r][c]
              if (k + 1 < tiles.length && grid[tiles[k + 1][0]][tiles[k + 1][1]] === v) {
                const [r2, c2] = tiles[k + 1]
                ng[tr][tc] = v * 2
                gained += v * 2
                nm.add(`${tr},${tc}`)
                na.push({ fr: r, fc: c, tr, tc, v }, { fr: r2, fc: c2, tr, tc, v })
                if (r !== tr || c !== tc || r2 !== tr || c2 !== tc) moved = true
                k += 2
              } else {
                ng[tr][tc] = v
                na.push({ fr: r, fc: c, tr, tc, v })
                if (r !== tr || c !== tc) moved = true
                k++
              }
              w++
            }
          }
          if (!moved) return
          grid = ng
          anims = na
          merged = nm
          fresh = new Set()
          spawn()
          animT = 0
          popT = 0
          moves++
          if (gained) {
            score += gained
            st.score(score)
            st.sfx.beep(300 + Math.min(gained, 2048) / 6, 0.08, 'triangle', 0.06)
          }
          if (!won && grid.some((row) => row.some((v) => v >= 2048))) {
            won = true
            wonBanner = 2.5
          }
          if (!canMove()) {
            over = true
            st.shake(6)
            st.end(score, `${moves} coups, tuile max ${Math.max(...grid.flat())}`, 1100)
          }
        }
        const finish = () => {
          if (st.over) return
          over = true
          st.end(score, `${moves} coups, tuile max ${Math.max(...grid.flat())}`, 500)
        }
        const px = (c: number) => BX + GAP + c * (CELL + GAP)
        const py = (r: number) => BY + GAP + r * (CELL + GAP)
        const tile = (g: CanvasRenderingContext2D, x: number, y: number, v: number, s = 1) => {
          const [bg, fg] = T2048[v] || ['#ff6fb1', '#fff']
          const sz = CELL * s
          const o = (CELL - sz) / 2
          if (v >= 128) glow(g, bg, v >= 1024 ? 22 : 12)
          fillRR(g, x + o, y + o, sz, sz, 14, bg)
          noGlow(g)
          const len = String(v).length
          txt(g, String(v), x + CELL / 2, y + CELL / 2 + 2, (len <= 2 ? 44 : len === 3 ? 38 : 30) * Math.max(0.6, s), fg, 'center', 800)
        }

        return {
          key(e, down) {
            if (!down) return false
            const k = e.key.toLowerCase()
            if (k === 'arrowup' || k === 'w' || k === 'z') move(-1, 0)
            else if (k === 'arrowdown' || k === 's') move(1, 0)
            else if (k === 'arrowleft' || k === 'a' || k === 'q') move(0, -1)
            else if (k === 'arrowright' || k === 'd') move(0, 1)
            else return false
            return true
          },
          pointer(kind, p) {
            if (kind === 'down') {
              if (hit(p, endBtn)) {
                finish()
                swipe = null
                return
              }
              swipe = p
            } else if (kind === 'move' && swipe) {
              const dx = p.x - swipe.x
              const dy = p.y - swipe.y
              if (Math.hypot(dx, dy) > 36) {
                if (Math.abs(dx) > Math.abs(dy)) move(0, dx > 0 ? 1 : -1)
                else move(dy > 0 ? 1 : -1, 0)
                swipe = null
              }
            } else if (kind === 'up') swipe = null
          },
          update(dt) {
            t += dt
            animT += dt
            popT += dt
            wonBanner = Math.max(0, wonBanner - dt)
          },
          draw(g) {
            backdrop(g, W, H, C.orange)
            txt(g, '2048', 20, 50, 44, C.yellow, 'left', 800)
            fillRR(g, 300, 20, 170, 58, 12, C.panel2)
            txt(g, 'SCORE', 385, 38, 14, C.dim, 'center', 700)
            txt(g, String(score), 385, 62, 24, C.text, 'center', 800)
            txt(g, 'Fusionne les tuiles', 20, 110, 16, C.dim, 'left', 600)
            button(g, endBtn, 'Terminer', C.red)
            fillRR(g, BX, BY, N * CELL + (N + 1) * GAP, N * CELL + (N + 1) * GAP, 18, C.panel2)
            for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) fillRR(g, px(c), py(r), CELL, CELL, 14, '#222833')
            if (animT < SLIDE) {
              const k = easeOut(animT / SLIDE)
              for (const a of anims) {
                const x = px(a.fc) + (px(a.tc) - px(a.fc)) * k
                const y = py(a.fr) + (py(a.tr) - py(a.fr)) * k
                tile(g, x, y, a.v)
              }
            } else {
              const pk = (popT - SLIDE) / 0.14
              for (let r = 0; r < N; r++)
                for (let c = 0; c < N; c++) {
                  const v = grid[r][c]
                  if (!v) continue
                  const key = `${r},${c}`
                  let s = 1
                  if (pk < 1) {
                    if (fresh.has(key)) s = clamp(pk, 0, 1) * 1
                    else if (merged.has(key)) s = 1 + 0.18 * Math.sin(clamp(pk, 0, 1) * Math.PI)
                  }
                  tile(g, px(c), py(r), v, fresh.has(key) && pk < 1 ? easeBack(pk) : s)
                }
            }
            txt(g, 'Glisse sur la grille ou utilise les flèches', W / 2, 622, 16, C.dim, 'center', 600)
            if (wonBanner > 0) {
              g.globalAlpha = Math.min(1, wonBanner)
              fillRR(g, 90, 300, 300, 80, 16, 'rgba(91,140,255,0.95)')
              txt(g, '2048 atteint !', W / 2, 340, 30, '#fff', 'center', 800)
              g.globalAlpha = 1
            }
            if (over) {
              g.fillStyle = 'rgba(10,12,16,0.6)'
              g.fillRect(0, 0, W, H)
              txt(g, 'Partie terminée', W / 2, H / 2 - 10, 36, C.text)
              txt(g, `${score} points`, W / 2, H / 2 + 32, 22, C.yellow)
            }
          },
        }
      },
      { realtime: false },
    )
  },
}

/* ====================================================================== */
/* 14. PONG                                                                */
/* ====================================================================== */
export const pongGame: SoloGame = {
  id: 'pong',
  name: 'Pong',
  icon: '🏓',
  desc: 'Duel contre l\'IA, premier à 7 points. Score = 100 par point marqué - 50 par point encaissé (minimum 0), donc 700 pour une victoire parfaite.',
  controls: 'Souris / glisse le doigt, ou flèches gauche-droite',
  kind: '2d',
  unit: 'pts',
  maxScore: 700,
  start(ctx) {
    const W = 480
    const H = 640
    return runGame(ctx, W, H, (st) => {
      const PW = ctx.difficulty === 'facile' ? 104 : ctx.difficulty === 'difficile' ? 78 : 92
      const PH = 14
      const R = 9
      const yTop = 48
      const yBot = H - 62
      const v0 = ctx.difficulty === 'facile' ? 330 : ctx.difficulty === 'difficile' ? 440 : 380
      const aiSpeed = ctx.difficulty === 'facile' ? 235 : ctx.difficulty === 'difficile' ? 400 : 310
      const aiErr = ctx.difficulty === 'facile' ? 46 : ctx.difficulty === 'difficile' ? 10 : 26
      let phase: 'ready' | 'serve' | 'play' | 'over' = 'ready'
      let px = W / 2
      let target = W / 2
      let ax = W / 2
      let aiOff = 0
      let bx = W / 2
      let by = H / 2
      let vx = 0
      let vy = 0
      let spd = v0
      let me = 0
      let ai = 0
      let serveT = 0
      let serveDir = 1
      let msg = ''
      let msgT = 0
      let t = 0
      const keys = { l: false, r: false }
      const trail: { x: number; y: number }[] = []
      const parts: Part[] = []

      const score = () => Math.max(0, me * 100 - ai * 50)
      const serve = (dir: number) => {
        phase = 'serve'
        serveT = 0.9
        serveDir = dir
        bx = W / 2
        by = H / 2
        vx = 0
        vy = 0
        spd = v0
        trail.length = 0
      }
      const launch = () => {
        const a = (st.rng() - 0.5) * 1.0
        vx = Math.sin(a) * spd
        vy = Math.cos(a) * spd * serveDir
        phase = 'play'
        aiOff = (st.rng() - 0.5) * 2 * aiErr
      }
      const point = (byMe: boolean) => {
        if (byMe) me++
        else ai++
        st.score(score())
        msg = byMe ? 'Point pour toi' : 'Point pour l\'IA'
        msgT = 1
        st.shake(5, 0.2)
        st.sfx.beep(byMe ? 660 : 180, 0.18, 'square', 0.07)
        if (me >= 7 || ai >= 7) {
          phase = 'over'
          st.end(score(), `${me} - ${ai}`, 1200)
        } else serve(byMe ? -1 : 1)
      }
      const bounceOff = (padX: number, dirY: number) => {
        const off = clamp((bx - padX) / (PW / 2 + R), -1, 1)
        spd = Math.min(spd * 1.045 + 6, v0 * 1.9)
        const a = off * 1.05
        vx = Math.sin(a) * spd
        vy = -dirY * Math.cos(a) * spd
        aiOff = (st.rng() - 0.5) * 2 * aiErr
        st.sfx.beep(dirY > 0 ? 440 : 330, 0.05, 'square', 0.05)
        burst(parts, bx, by, 8, C.cyan, 120, 0.3, 3)
      }

      return {
        key(e, down) {
          const k = e.key.toLowerCase()
          if (k === 'arrowleft' || k === 'a' || k === 'q') keys.l = down
          else if (k === 'arrowright' || k === 'd') keys.r = down
          else if (k === ' ' || k === 'enter') {
            if (down && phase === 'ready') serve(1)
            else return true
            return true
          } else return false
          if (down && phase === 'ready') serve(1)
          return true
        },
        pointer(kind, p) {
          target = clamp(p.x, PW / 2, W - PW / 2)
          if (kind === 'down' && phase === 'ready') serve(1)
        },
        update(dt) {
          t += dt
          msgT = Math.max(0, msgT - dt)
          stepParts(parts, dt)
          if (keys.l || keys.r) target = clamp(target + ((keys.r ? 1 : 0) - (keys.l ? 1 : 0)) * 560 * dt, PW / 2, W - PW / 2)
          px += (target - px) * Math.min(1, dt * 22)
          if (phase === 'ready' || phase === 'over') {
            ax += Math.sin(t * 1.5) * 0.4
            return
          }
          // IA
          const aimX = phase === 'play' && vy < 0 ? bx + aiOff : W / 2
          const dx = aimX - ax
          const mv = aiSpeed * dt
          ax += clamp(dx, -mv, mv)
          ax = clamp(ax, PW / 2, W - PW / 2)
          if (phase === 'serve') {
            serveT -= dt
            if (serveT <= 0) launch()
            return
          }
          const steps = Math.ceil((spd * dt) / 4)
          for (let i = 0; i < steps && phase === 'play'; i++) {
            bx += (vx * dt) / steps
            by += (vy * dt) / steps
            if (bx < R) {
              bx = R
              vx = Math.abs(vx)
              st.sfx.beep(260, 0.03, 'square', 0.04)
            } else if (bx > W - R) {
              bx = W - R
              vx = -Math.abs(vx)
              st.sfx.beep(260, 0.03, 'square', 0.04)
            }
            // raquette joueuse (bas)
            if (vy > 0 && by + R >= yBot && by - R <= yBot + PH && Math.abs(bx - px) <= PW / 2 + R) {
              by = yBot - R
              bounceOff(px, 1)
            } else if (vy < 0 && by - R <= yTop + PH && by + R >= yTop && Math.abs(bx - ax) <= PW / 2 + R) {
              by = yTop + PH + R
              bounceOff(ax, -1)
            }
            if (by > H + 20) point(false)
            else if (by < -20) point(true)
          }
          trail.push({ x: bx, y: by })
          if (trail.length > 10) trail.shift()
        },
        draw(g) {
          backdrop(g, W, H, C.cyan)
          // terrain
          g.strokeStyle = 'rgba(255,255,255,0.12)'
          g.lineWidth = 3
          g.setLineDash([14, 12])
          g.beginPath()
          g.moveTo(10, H / 2)
          g.lineTo(W - 10, H / 2)
          g.stroke()
          g.setLineDash([])
          txt(g, String(ai), W - 40, H / 2 - 40, 44, 'rgba(255,255,255,0.35)', 'center', 800)
          txt(g, String(me), W - 40, H / 2 + 40, 44, 'rgba(255,255,255,0.35)', 'center', 800)
          txt(g, 'IA', 40, H / 2 - 28, 18, C.dim, 'center', 700)
          txt(g, 'Toi', 40, H / 2 + 28, 18, C.dim, 'center', 700)
          txt(g, 'Premier à 7', W / 2, 24, 16, C.dim, 'center', 600)
          // traînée
          trail.forEach((q, i) => {
            g.globalAlpha = (i / trail.length) * 0.35
            circle(g, q.x, q.y, R * (0.4 + i / trail.length * 0.5), C.cyan)
          })
          g.globalAlpha = 1
          glow(g, C.red, 14)
          fillRR(g, ax - PW / 2, yTop, PW, PH, 7, C.red)
          glow(g, C.green, 14)
          fillRR(g, px - PW / 2, yBot, PW, PH, 7, C.green)
          glow(g, '#fff', 16)
          circle(g, bx, by, R, '#fff')
          noGlow(g)
          drawParts(g, parts)
          if (msgT > 0) {
            g.globalAlpha = Math.min(1, msgT * 2)
            txt(g, msg, W / 2, H / 2 + 110, 26, C.yellow, 'center', 800)
            g.globalAlpha = 1
          }
          if (phase === 'ready') readyScreen(g, W, H, 'Pong', ['Prêt ?', 'Bouge la raquette verte, premier à 7'], t)
          if (phase === 'serve' && serveT > 0.3 && me + ai > 0) {
            /* rien */
          }
          if (phase === 'over') {
            g.fillStyle = 'rgba(10,12,16,0.6)'
            g.fillRect(0, 0, W, H)
            txt(g, me > ai ? 'Victoire !' : 'Défaite', W / 2, H / 2 - 14, 40, me > ai ? C.green : C.red)
            txt(g, `${me} - ${ai}  |  ${score()} pts`, W / 2, H / 2 + 30, 22, C.text)
          }
        },
      }
    })
  },
}

// utilitaires non utilisés ailleurs : évite les avertissements d'import inutilisé
void rrect
void easeBack

// Casse-briques, Flappy, Dino, Envahisseurs
import type { SoloGame } from './types'
import {
  C, backdrop, burst, circle, clamp, drawParts, fillRR, glow, hud, noGlow, readyScreen, rint,
  runGame, stepParts, strokeRR, txt, type G2, type Part, type Pt,
} from './kit'

const isStartKey = (e: KeyboardEvent) =>
  e.key === ' ' || e.key === 'Enter' || e.key.startsWith('Arrow') || e.key.length === 1

/* ====================================================================== */
/* CASSE-BRIQUES                                                           */
/* ====================================================================== */
const BRICK_COLORS = ['#ff5d6c', '#ff9f5a', '#ffd166', '#3ddc97', '#4dd0e1', '#5b8cff', '#b388ff', '#ff6fb1']

export const breakoutGame: SoloGame = {
  id: 'breakout',
  name: 'Casse-briques',
  icon: '🧱',
  desc: 'Renvoie la balle avec ta raquette et détruis toutes les briques. Les niveaux s\'enchaînent, plus rapides et plus costauds. 3 vies. Score = points (les briques du haut valent plus).',
  controls: 'Souris / glisse le doigt ou flèches pour la raquette, clic / toucher / Espace pour lancer',
  kind: '2d',
  unit: 'pts',
  maxScore: 20000,
  start(ctx) {
    const W = 480
    const H = 640
    return runGame(ctx, W, H, (st) => {
      const diff = ctx.difficulty
      const PW = diff === 'facile' ? 116 : diff === 'difficile' ? 76 : 94
      const PH = 14
      const PY = H - 60
      const R = 8
      const BASE = diff === 'facile' ? 330 : diff === 'difficile' ? 430 : 380
      const TOP = 52
      const COLS = 9
      const BW = 48
      const BH = 20
      const BG = 4
      const BX0 = (W - (COLS * BW + (COLS - 1) * BG)) / 2
      const BY0 = 96
      type Brick = { c: number; r: number; hp: number; max: number }
      let bricks: Brick[] = []
      let phase: 'ready' | 'play' | 'clear' | 'over' = 'ready'
      let stuck = true
      let level = 1
      let lives = 3
      let score = 0
      let px = W / 2
      let target = W / 2
      let bx = W / 2
      let by = PY - R - 1
      let vx = 0
      let vy = 0
      let spd = BASE
      let t = 0
      let clearT = 0
      const keys = { l: false, r: false }
      const parts: Part[] = []
      const trail: Pt[] = []

      const build = () => {
        bricks = []
        const rows = Math.min(8, 4 + level)
        const pat = level === 1 ? 0 : Math.floor(st.rng() * 4)
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < COLS; c++) {
            if (pat === 1 && (r + c) % 2 === 1) continue
            if (pat === 2 && c % 4 === 2) continue
            if (pat === 3 && Math.abs(c - 4) > r + 1) continue
            const hp = level >= 2 && r < Math.min(level - 1, 3) ? 2 : 1
            bricks.push({ c, r, hp, max: hp })
          }
      }
      const park = () => {
        stuck = true
        vx = 0
        vy = 0
        spd = Math.min(BASE * (1 + 0.07 * (level - 1)), BASE * 1.55)
        trail.length = 0
      }
      const launch = () => {
        if (!stuck) return
        stuck = false
        const a = (st.rng() - 0.5) * 0.7
        vx = Math.sin(a) * spd
        vy = -Math.cos(a) * spd
      }
      build()
      park()

      const brickRect = (b: Brick) => ({ x: BX0 + b.c * (BW + BG), y: BY0 + b.r * (BH + BG) })
      const hitBrick = (): Brick | null => {
        for (const b of bricks) {
          const { x, y } = brickRect(b)
          const dx = bx - clamp(bx, x, x + BW)
          const dy = by - clamp(by, y, y + BH)
          if (dx * dx + dy * dy < R * R) return b
        }
        return null
      }
      const damage = (b: Brick) => {
        b.hp--
        const { x, y } = brickRect(b)
        if (b.hp <= 0) {
          bricks.splice(bricks.indexOf(b), 1)
          score += (8 - b.r) * 10
          st.score(score)
          burst(parts, x + BW / 2, y + BH / 2, 10, BRICK_COLORS[b.r % 8], 150, 0.5, 3)
          st.sfx.beep(380 + (8 - b.r) * 45, 0.06, 'square', 0.05)
          if (!bricks.length) {
            phase = 'clear'
            clearT = 1.6
            score += 100 * level
            st.score(score)
            st.sfx.beep(660, 0.12, 'triangle', 0.08)
            st.sfx.beep(880, 0.16, 'triangle', 0.08, 0.12)
          }
        } else {
          burst(parts, x + BW / 2, y + BH / 2, 4, '#fff', 90, 0.25, 2)
          st.sfx.beep(260, 0.05, 'square', 0.05)
        }
      }
      const begin = () => {
        if (phase === 'ready') phase = 'play'
      }
      const lose = () => {
        lives--
        st.shake(7)
        burst(parts, bx, H - 20, 18, C.red, 200, 0.6, 3)
        st.sfx.beep(150, 0.3, 'sawtooth', 0.07)
        if (lives <= 0) {
          phase = 'over'
          st.end(score, `Niveau ${level}`)
        } else park()
      }

      return {
        key(e, down) {
          const k = e.key.toLowerCase()
          if (k === 'arrowleft' || k === 'a' || k === 'q') keys.l = down
          else if (k === 'arrowright' || k === 'd') keys.r = down
          else if (k === ' ' || k === 'enter' || k === 'arrowup' || k === 'w' || k === 'z') {
            if (down) {
              if (phase === 'ready') begin()
              else if (phase === 'play') launch()
            }
            return true
          } else {
            if (down && phase === 'ready' && isStartKey(e)) begin()
            return false
          }
          if (down) begin()
          return true
        },
        pointer(kind, p) {
          target = clamp(p.x, PW / 2, W - PW / 2)
          if (kind === 'down') {
            if (phase === 'ready') begin()
            else if (phase === 'play') launch()
          }
        },
        update(dt) {
          t += dt
          stepParts(parts, dt)
          if (keys.l || keys.r) target = clamp(target + ((keys.r ? 1 : 0) - (keys.l ? 1 : 0)) * 620 * dt, PW / 2, W - PW / 2)
          px += (target - px) * Math.min(1, dt * 26)
          if (phase === 'clear') {
            clearT -= dt
            if (clearT <= 0) {
              level++
              build()
              park()
              phase = 'play'
            }
            return
          }
          if (phase === 'ready' || phase === 'over') {
            if (phase === 'ready') {
              bx = px
              by = PY - R - 1
            }
            return
          }
          if (stuck) {
            bx = px
            by = PY - R - 1
            return
          }
          const steps = Math.max(1, Math.ceil((spd * dt) / 4))
          for (let i = 0; i < steps && phase === 'play' && !stuck; i++) {
            const sx = (vx * dt) / steps
            const sy = (vy * dt) / steps
            bx += sx
            if (bx < R) {
              bx = R
              vx = Math.abs(vx)
              st.sfx.beep(240, 0.03, 'square', 0.03)
            } else if (bx > W - R) {
              bx = W - R
              vx = -Math.abs(vx)
              st.sfx.beep(240, 0.03, 'square', 0.03)
            }
            let b = hitBrick()
            if (b) {
              bx -= sx
              vx = -vx
              damage(b)
              if (phase !== 'play') break
            }
            by += sy
            if (by < TOP + R) {
              by = TOP + R
              vy = Math.abs(vy)
              st.sfx.beep(240, 0.03, 'square', 0.03)
            }
            b = hitBrick()
            if (b) {
              by -= sy
              vy = -vy
              damage(b)
              if (phase !== 'play') break
            }
            if (vy > 0 && by + R >= PY && by - R <= PY + PH && Math.abs(bx - px) <= PW / 2 + R * 0.7) {
              by = PY - R
              const a = clamp((bx - px) / (PW / 2 + R), -1, 1) * 1.1
              vx = Math.sin(a) * spd
              vy = -Math.cos(a) * spd
              st.sfx.beep(330, 0.05, 'triangle', 0.07)
              burst(parts, bx, PY, 5, C.cyan, 110, 0.25, 2)
            }
            if (by > H + R) {
              lose()
              break
            }
          }
          trail.push({ x: bx, y: by })
          if (trail.length > 9) trail.shift()
        },
        draw(g) {
          backdrop(g, W, H, C.blue)
          hud(g, W, `Score ${score}`, `Niveau ${level}`, `Vies ${lives}`, 28)
          g.fillStyle = C.line
          g.fillRect(0, TOP - 2, W, 2)
          for (const b of bricks) {
            const { x, y } = brickRect(b)
            const col = BRICK_COLORS[b.r % 8]
            fillRR(g, x, y, BW, BH, 5, col)
            g.fillStyle = 'rgba(255,255,255,0.22)'
            g.fillRect(x + 4, y + 3, BW - 8, 3)
            if (b.max === 2) {
              strokeRR(g, x + 1, y + 1, BW - 2, BH - 2, 5, b.hp === 2 ? '#fff' : 'rgba(0,0,0,0.35)', 2)
            }
          }
          trail.forEach((q, i) => {
            g.globalAlpha = (i / trail.length) * 0.3
            circle(g, q.x, q.y, R * (0.4 + (i / trail.length) * 0.5), '#fff')
          })
          g.globalAlpha = 1
          glow(g, C.green, 14)
          fillRR(g, px - PW / 2, PY, PW, PH, 7, C.green)
          glow(g, '#fff', 14)
          circle(g, bx, by, R, '#fff')
          noGlow(g)
          drawParts(g, parts)
          if (phase === 'play' && stuck) txt(g, 'Clique ou appuie sur Espace pour lancer', W / 2, PY - 40, 16, C.yellow, 'center', 700)
          if (phase === 'clear') {
            fillRR(g, 90, 300, 300, 80, 16, 'rgba(61,220,151,0.95)')
            txt(g, `Niveau ${level} terminé !`, W / 2, 340, 26, '#06281a', 'center', 800)
          }
          if (phase === 'ready')
            readyScreen(g, W, H, 'Casse-briques', ['Prêt ?', 'Bouge la raquette, puis lance la balle'], t, 380)
          if (phase === 'over') {
            g.fillStyle = 'rgba(10,12,16,0.6)'
            g.fillRect(0, 0, W, H)
            txt(g, 'Partie terminée', W / 2, H / 2 - 12, 38, C.red)
            txt(g, `${score} points`, W / 2, H / 2 + 30, 22, C.text)
          }
        },
      }
    })
  },
}

/* ====================================================================== */
/* FLAPPY                                                                  */
/* ====================================================================== */
export const flappyGame: SoloGame = {
  id: 'flappy',
  name: 'Flappy',
  icon: '🐤',
  desc: 'Bats des ailes pour passer entre les tuyaux sans les toucher. Les tuyaux sont les mêmes pour tous les joueurs. Score = nombre de tuyaux franchis.',
  controls: 'Espace / flèche haut / clic / toucher pour battre des ailes',
  kind: '2d',
  unit: 'tuyaux',
  maxScore: 1000,
  start(ctx) {
    const W = 480
    const H = 640
    return runGame(ctx, W, H, (st) => {
      const diff = ctx.difficulty
      const GY = H - 80
      const BXP = 130
      const BR = 15
      const GAPH = diff === 'facile' ? 205 : diff === 'difficile' ? 150 : 175
      const SPD = diff === 'facile' ? 150 : diff === 'difficile' ? 200 : 175
      const SP = diff === 'facile' ? 290 : diff === 'difficile' ? 235 : 262
      const PWD = 72
      const GRAV = 1750
      const FLAP = -540
      type Pipe = { x: number; gy: number; passed: boolean }
      let pipes: Pipe[] = []
      let phase: 'ready' | 'play' | 'dead' = 'ready'
      let by = 280
      let vy = 0
      let score = 0
      let t = 0
      let lastC = 300
      let ground = 0
      const parts: Part[] = []
      const maxD = diff === 'facile' ? 120 : diff === 'difficile' ? 175 : 150

      const spawn = (x: number) => {
        const lo = 80 + GAPH / 2
        const hi = GY - 50 - GAPH / 2
        const c = clamp(lastC + (st.rng() * 2 - 1) * maxD, lo, hi)
        lastC = c
        pipes.push({ x, gy: c, passed: false })
      }
      spawn(W + 120)
      const flap = () => {
        if (phase === 'ready') phase = 'play'
        if (phase !== 'play') return
        vy = FLAP
        st.sfx.beep(520, 0.06, 'triangle', 0.05)
        burst(parts, BXP - 10, by + 6, 3, '#fff', 60, 0.3, 2)
      }
      const die = () => {
        if (phase === 'dead') return
        phase = 'dead'
        st.shake(8)
        st.sfx.beep(160, 0.3, 'sawtooth', 0.07)
        burst(parts, BXP, by, 22, C.yellow, 220, 0.7, 4)
        st.end(score, `${score} tuyau${score > 1 ? 'x' : ''}`)
      }
      const circRect = (cx: number, cy: number, x: number, y: number, w: number, h: number) => {
        const dx = cx - clamp(cx, x, x + w)
        const dy = cy - clamp(cy, y, y + h)
        return dx * dx + dy * dy < (BR - 2) * (BR - 2)
      }

      return {
        key(e, down) {
          const k = e.key.toLowerCase()
          if (k === ' ' || k === 'arrowup' || k === 'w' || k === 'z' || k === 'enter') {
            if (down && !e.repeat) flap()
            return true
          }
          if (down && phase === 'ready' && isStartKey(e)) flap()
          return false
        },
        pointer(kind) {
          if (kind === 'down') flap()
        },
        update(dt) {
          t += dt
          stepParts(parts, dt)
          if (phase === 'ready') {
            by = 280 + Math.sin(t * 4) * 10
            ground = (ground + SPD * 0.5 * dt) % 40
            return
          }
          if (phase === 'dead') {
            vy = Math.min(vy + GRAV * dt, 800)
            by = Math.min(GY - BR, by + vy * dt)
            return
          }
          ground = (ground + SPD * dt) % 40
          vy = Math.min(vy + GRAV * dt, 780)
          by += vy * dt
          if (by < BR) {
            by = BR
            vy = Math.max(vy, 0)
          }
          for (const p of pipes) p.x -= SPD * dt
          while (pipes[0] && pipes[0].x + PWD < -10) pipes.shift()
          const last = pipes[pipes.length - 1]
          if (!last || last.x < W + 20) spawn((last ? last.x : W) + SP)
          for (const p of pipes) {
            if (!p.passed && p.x + PWD < BXP - BR) {
              p.passed = true
              score++
              st.score(score)
              st.sfx.beep(880, 0.08, 'square', 0.05)
            }
            if (
              circRect(BXP, by, p.x, -10, PWD, p.gy - GAPH / 2 + 10) ||
              circRect(BXP, by, p.x, p.gy + GAPH / 2, PWD, GY - (p.gy + GAPH / 2))
            ) {
              die()
              return
            }
          }
          if (by + BR >= GY) {
            by = GY - BR
            die()
          }
        },
        draw(g) {
          const sky = g.createLinearGradient(0, 0, 0, GY)
          sky.addColorStop(0, '#0e1a33')
          sky.addColorStop(1, '#1d3b63')
          g.fillStyle = sky
          g.fillRect(0, 0, W, H)
          // nuages / étoiles
          g.fillStyle = 'rgba(255,255,255,0.08)'
          for (let i = 0; i < 6; i++) {
            const cx = (((i * 173 - t * 14 * (1 + (i % 3) * 0.4)) % (W + 160)) + W + 160) % (W + 160) - 80
            fillRR(g, cx - 50, 90 + i * 70 + (i % 2) * 20, 100, 26, 13, 'rgba(255,255,255,0.07)')
          }
          // tuyaux
          for (const p of pipes) {
            const top = p.gy - GAPH / 2
            const bot = p.gy + GAPH / 2
            g.fillStyle = '#2fb87a'
            g.fillRect(p.x, -4, PWD, top + 4)
            g.fillRect(p.x, bot, PWD, GY - bot)
            g.fillStyle = '#46dd98'
            g.fillRect(p.x + 8, -4, 10, top + 4)
            g.fillRect(p.x + 8, bot, 10, GY - bot)
            fillRR(g, p.x - 6, top - 26, PWD + 12, 26, 6, '#3ddc97')
            fillRR(g, p.x - 6, bot, PWD + 12, 26, 6, '#3ddc97')
            g.fillStyle = 'rgba(0,0,0,0.18)'
            g.fillRect(p.x + PWD - 12, -4, 12, top - 22)
            g.fillRect(p.x + PWD - 12, bot + 26, 12, GY - bot - 26)
          }
          // sol
          g.fillStyle = '#2b3342'
          g.fillRect(0, GY, W, H - GY)
          g.fillStyle = '#3ddc97'
          g.fillRect(0, GY, W, 8)
          g.fillStyle = 'rgba(0,0,0,0.25)'
          for (let x = -40 + ground * -1; x < W + 40; x += 40) g.fillRect(x, GY + 8, 20, 8)
          // oiseau
          g.save()
          g.translate(BXP, by)
          g.rotate(clamp(vy / 900, -0.5, 1.1))
          glow(g, C.yellow, 14)
          circle(g, 0, 0, BR, C.yellow)
          noGlow(g)
          const wy = Math.sin(t * 22) * 4
          g.beginPath()
          g.ellipse(-4, 3 + wy * 0.3, 9, 6, -0.3, 0, Math.PI * 2)
          g.fillStyle = '#ffb300'
          g.fill()
          circle(g, 6, -5, 5, '#fff')
          circle(g, 8, -5, 2.4, '#0f1115')
          g.beginPath()
          g.moveTo(12, 0)
          g.lineTo(23, 3)
          g.lineTo(12, 7)
          g.closePath()
          g.fillStyle = C.orange
          g.fill()
          g.restore()
          drawParts(g, parts)
          txt(g, String(score), W / 2, 70, 60, 'rgba(255,255,255,0.9)', 'center', 800)
          if (phase === 'ready') readyScreen(g, W, H, 'Flappy', ['Prêt ?', 'Bats des ailes pour passer entre les tuyaux'], t, 420)
          if (phase === 'dead') {
            txt(g, 'Raté !', W / 2, H / 2 - 20, 42, C.red)
          }
        },
      }
    })
  },
}

/* ====================================================================== */
/* DINO                                                                    */
/* ====================================================================== */
export const dinoGame: SoloGame = {
  id: 'dino',
  name: 'Dino',
  icon: '🦖',
  desc: 'Cours le plus loin possible : saute par-dessus les cactus et baisse-toi sous les oiseaux. Ça accélère sans cesse. Score = distance parcourue.',
  controls: 'Espace / flèche haut = sauter, flèche bas = se baisser ; tactile : toucher le haut = sauter, maintenir le bas = se baisser',
  kind: '2d',
  unit: 'm',
  maxScore: 60000,
  start(ctx) {
    const W = 640
    const H = 360
    return runGame(ctx, W, H, (st) => {
      const diff = ctx.difficulty
      const GY = 290
      const PX = 86
      const GRAV = 2300
      const JV = -760
      const V0 = diff === 'facile' ? 250 : diff === 'difficile' ? 340 : 295
      const ACC = diff === 'facile' ? 6 : diff === 'difficile' ? 11 : 8
      const VMAX = 760
      type Obs = { wx: number; w: number; h: number; lift: number; kind: 'cactus' | 'bird'; seed: number }
      let obs: Obs[] = []
      let phase: 'ready' | 'play' | 'dead' = 'ready'
      let cam = 0
      let speed = V0
      let h = 0
      let vy = 0
      let duck = false
      let duckKey = false
      let duckPtr = false
      let nextX = 520
      let t = 0
      let dist = 0
      let score = 0
      let heldJump = false
      const parts: Part[] = []

      const spawnNext = () => {
        const score10 = cam / 10
        const bird = score10 > 250 && st.rng() < 0.28
        if (bird) {
          const low = st.rng() < 0.4
          obs.push({ wx: nextX, w: 40, h: 24, lift: low ? 6 : 28, kind: 'bird', seed: st.rng() * 10 })
          nextX += 40
        } else {
          const n = st.rng() < 0.55 ? 1 : st.rng() < 0.6 ? 2 : 3
          for (let i = 0; i < n; i++) {
            const big = st.rng() < 0.5
            const w = big ? 24 : 18
            obs.push({ wx: nextX, w, h: big ? 52 : 36, lift: 0, kind: 'cactus', seed: st.rng() * 10 })
            nextX += w + 3
          }
        }
        nextX += speed * (0.72 + st.rng() * 0.8) + 110
      }
      const jump = () => {
        if (phase === 'ready') phase = 'play'
        if (phase !== 'play') return
        if (h <= 0.5) {
          vy = JV
          heldJump = true
          st.sfx.beep(420, 0.07, 'square', 0.04)
        }
      }
      const die = () => {
        phase = 'dead'
        st.shake(8)
        st.sfx.beep(140, 0.35, 'sawtooth', 0.07)
        burst(parts, PX + 18, GY - h - 20, 24, C.red, 220, 0.7, 4)
        st.end(score, `${score} m`)
      }
      const mt = () => {
        while (nextX < cam + W + 80) spawnNext()
      }
      mt()

      return {
        key(e, down) {
          const k = e.key.toLowerCase()
          if (k === ' ' || k === 'arrowup' || k === 'w' || k === 'z') {
            if (down) {
              if (!e.repeat) jump()
            } else {
              heldJump = false
              if (vy < -300) vy = -300
            }
            return true
          }
          if (k === 'arrowdown' || k === 's') {
            duckKey = down
            return true
          }
          if (down && phase === 'ready' && isStartKey(e)) jump()
          return false
        },
        pointer(kind, p) {
          if (kind === 'down') {
            if (p.y > H * 0.66 && phase === 'play') duckPtr = true
            else jump()
          } else if (kind === 'up') {
            duckPtr = false
            heldJump = false
            if (vy < -300) vy = -300
          }
        },
        update(dt) {
          t += dt
          stepParts(parts, dt)
          if (phase !== 'play') return
          speed = Math.min(VMAX, speed + ACC * dt)
          cam += speed * dt
          dist = cam / 10
          score = Math.min(60000, Math.floor(dist))
          st.score(score)
          duck = (duckKey || duckPtr) && h <= 0.5
          if (h > 0.5 || vy < 0) {
            const g2 = (duckKey || duckPtr) && vy > 0 ? GRAV * 2.6 : GRAV
            vy += g2 * dt
            h -= vy * dt
            if (h <= 0) {
              h = 0
              vy = 0
            }
          }
          mt()
          while (obs[0] && obs[0].wx + obs[0].w < cam - 80) obs.shift()
          // collision
          const bw = duck ? 40 : 28
          const bh = duck ? 22 : 40
          const bx0 = PX + 6
          const bb = h + 3
          for (const o of obs) {
            const ox = o.wx - cam
            if (ox > PX + 60 || ox + o.w < PX - 10) continue
            const x0 = ox + 3
            const x1 = ox + o.w - 3
            const y0 = o.lift + 3
            const y1 = o.lift + o.h - 3
            if (bx0 < x1 && bx0 + bw > x0 && bb < y1 && bb + bh > y0) {
              die()
              return
            }
          }
        },
        draw(g) {
          const sky = g.createLinearGradient(0, 0, 0, GY)
          sky.addColorStop(0, '#12182a')
          sky.addColorStop(1, '#1f2a45')
          g.fillStyle = sky
          g.fillRect(0, 0, W, H)
          // montagnes lointaines
          g.fillStyle = '#18213a'
          for (let i = -1; i < 6; i++) {
            const mx = i * 160 - ((cam * 0.15) % 160)
            g.beginPath()
            g.moveTo(mx, GY)
            g.lineTo(mx + 80, GY - 70 - ((i * 37) % 40))
            g.lineTo(mx + 160, GY)
            g.fill()
          }
          // nuages
          for (let i = 0; i < 5; i++) {
            const cx = ((((i * 190 - cam * 0.3) % 760) + 760) % 760) - 100
            fillRR(g, cx, 50 + (i % 3) * 36, 70, 18, 9, 'rgba(255,255,255,0.08)')
          }
          // sol
          g.fillStyle = '#2b3342'
          g.fillRect(0, GY, W, H - GY)
          g.fillStyle = C.dim
          g.fillRect(0, GY, W, 3)
          g.fillStyle = 'rgba(255,255,255,0.14)'
          for (let i = 0; i < 24; i++) {
            const gx = ((((i * 61 - cam) % 1500) + 1500) % 1500) - 30
            g.fillRect(gx, GY + 14 + (i % 4) * 12, 8 + (i % 3) * 6, 2)
          }
          // obstacles
          for (const o of obs) {
            const ox = o.wx - cam
            if (ox > W + 40 || ox + o.w < -40) continue
            if (o.kind === 'cactus') {
              const top = GY - o.h
              fillRR(g, ox + o.w * 0.28, top, o.w * 0.44, o.h, 4, '#3ddc97')
              fillRR(g, ox, top + o.h * 0.32, o.w * 0.36, 6, 3, '#34c487')
              fillRR(g, ox, top + o.h * 0.18, 6, o.h * 0.2, 3, '#34c487')
              fillRR(g, ox + o.w * 0.64, top + o.h * 0.48, o.w * 0.36, 6, 3, '#34c487')
              fillRR(g, ox + o.w - 6, top + o.h * 0.3, 6, o.h * 0.22, 3, '#34c487')
            } else {
              const by0 = GY - o.lift - o.h
              const fl = Math.sin(t * 16 + o.seed) > 0
              fillRR(g, ox + 6, by0 + 8, 28, 12, 6, C.orange)
              fillRR(g, ox + 28, by0 + 6, 12, 8, 4, C.orange)
              g.beginPath()
              g.moveTo(ox + 40, by0 + 9)
              g.lineTo(ox + 48, by0 + 11)
              g.lineTo(ox + 40, by0 + 13)
              g.fillStyle = C.yellow
              g.fill()
              circle(g, ox + 33, by0 + 9, 1.8, '#0f1115')
              g.beginPath()
              g.moveTo(ox + 12, by0 + 10)
              g.lineTo(ox + 24, by0 + (fl ? -2 : 20))
              g.lineTo(ox + 28, by0 + 10)
              g.fillStyle = '#ffb870'
              g.fill()
            }
          }
          // dino
          const feet = GY - h
          const run = Math.floor(t * 12) % 2 === 0
          const col = phase === 'dead' ? '#8b94a5' : '#7dffc0'
          if (duck) {
            fillRR(g, PX, feet - 22, 42, 16, 6, col)
            fillRR(g, PX + 30, feet - 24, 22, 14, 5, col)
            circle(g, PX + 45, feet - 19, 2.4, '#0f1115')
            g.beginPath()
            g.moveTo(PX, feet - 18)
            g.lineTo(PX - 10, feet - 12)
            g.lineTo(PX + 2, feet - 8)
            g.fillStyle = col
            g.fill()
            fillRR(g, PX + 8, feet - 8, 7, 8, 2, col)
            fillRR(g, PX + 24, feet - 8, 7, 8, 2, col)
          } else {
            fillRR(g, PX + 2, feet - 34, 28, 24, 8, col)
            fillRR(g, PX + 16, feet - 46, 26, 18, 6, col)
            circle(g, PX + 34, feet - 40, 2.6, '#0f1115')
            g.fillStyle = '#0f1115'
            g.fillRect(PX + 30, feet - 32, 12, 2)
            g.beginPath()
            g.moveTo(PX + 4, feet - 28)
            g.lineTo(PX - 10, feet - 18)
            g.lineTo(PX + 6, feet - 16)
            g.fillStyle = col
            g.fill()
            const l1 = h > 0.5 ? 0 : run ? 0 : 5
            const l2 = h > 0.5 ? 0 : run ? 5 : 0
            fillRR(g, PX + 8, feet - 12 - l1 * 0, 7, 12 - l1, 2, col)
            fillRR(g, PX + 20, feet - 12, 7, 12 - l2, 2, col)
          }
          drawParts(g, parts)
          hud(g, W, `Distance ${score} m`, '', `Vitesse ${Math.round(speed / 10)}`, 26)
          if (phase === 'play') {
            g.globalAlpha = 0.25
            txt(g, 'maintenir ici = se baisser', W / 2, H - 22, 16, C.dim, 'center', 600)
            g.globalAlpha = 1
          }
          if (phase === 'ready') readyScreen(g, W, H, 'Dino', ['Prêt ?', 'Espace = sauter, flèche bas = se baisser'], t, 150)
          if (phase === 'dead') {
            txt(g, 'Aïe !', W / 2, 120, 40, C.red)
            txt(g, `${score} m`, W / 2, 162, 24, C.text)
          }
        },
      }
    })
  },
}

/* ====================================================================== */
/* ENVAHISSEURS                                                            */
/* ====================================================================== */
const SPR_A1 = ['...##...', '..####..', '.######.', '##.##.##', '########', '..#..#..', '.#.##.#.', '#.#..#.#']
const SPR_A2 = ['...##...', '..####..', '.######.', '##.##.##', '########', '.#.##.#.', '#......#', '.#....#.']
const SPR_B1 = ['..#.....#..', '...#...#...', '..#######..', '.##.###.##.', '###########', '#.#######.#', '#.#.....#.#', '...##.##...']
const SPR_B2 = ['..#.....#..', '#..#...#..#', '#.#######.#', '###.###.###', '###########', '.#########.', '..#.....#..', '.#.......#.']
const SPR_C1 = ['....####....', '.##########.', '############', '###..##..###', '############', '...##..##...', '..##.##.##..', '##........##']
const SPR_C2 = ['....####....', '.##########.', '############', '###..##..###', '############', '..###..###..', '.##..##..##.', '..##....##..']
const SPRITES: string[][][] = [[SPR_A1, SPR_A2], [SPR_B1, SPR_B2], [SPR_C1, SPR_C2]]
const ALIEN_COL = [C.purple, C.cyan, C.green]
function drawSprite(g: G2, rows: string[], cx: number, y: number, px: number, color: string) {
  const w = rows[0].length * px
  const x0 = cx - w / 2
  g.fillStyle = color
  for (let r = 0; r < rows.length; r++)
    for (let c = 0; c < rows[r].length; c++) if (rows[r][c] === '#') g.fillRect(x0 + c * px, y + r * px, px, px)
}

export const invadersGame: SoloGame = {
  id: 'invaders',
  name: 'Envahisseurs',
  icon: '👾',
  desc: 'Détruis la flotte extraterrestre avant qu\'elle n\'atterrisse. Abrite-toi derrière les boucliers, vise la soucoupe bonus. 3 vies, vagues de plus en plus rapides. Score = points.',
  controls: 'Flèches / ZQSD + Espace pour tirer ; souris ou doigt pour déplacer, appui maintenu pour tirer',
  kind: '2d',
  unit: 'pts',
  maxScore: 50000,
  start(ctx) {
    const W = 480
    const H = 640
    return runGame(ctx, W, H, (st) => {
      const diff = ctx.difficulty
      const COLS = 8
      const ROWS = 5
      const SX = 46
      const SY = 36
      const CW = 36
      const AW = 30
      const AH = 24
      const PY = H - 52
      const dMul = diff === 'facile' ? 0.8 : diff === 'difficile' ? 1.25 : 1
      type Alien = { c: number; r: number; alive: boolean }
      type Shot = { x: number; y: number }
      let aliens: Alien[] = []
      let ox = 30
      let oy = 90
      let dir = 1
      let level = 1
      let lives = 3
      let score = 0
      let phase: 'ready' | 'play' | 'clear' | 'over' = 'ready'
      let px = W / 2
      let target = W / 2
      let fireCd = 0
      let firing = false
      let spaceHeld = false
      let invuln = 0
      let enemyCd = 1
      let animT = 0
      let clearT = 0
      let t = 0
      let ufo: { x: number; d: number; pts: number } | null = null
      let ufoCd = 14
      let ufoMsg: { x: number; y: number; txt: string; t: number } | null = null
      const keys = { l: false, r: false }
      let pShots: Shot[] = []
      let eShots: Shot[] = []
      const parts: Part[] = []
      // boucliers : grille de cellules
      const BCOLS = 10
      const BROWS = 7
      const BC = 5
      const BUNKERS = 4
      const BTOP = H - 160
      const bunkers: Uint8Array[] = []
      const bunkerX = (i: number) => 40 + i * ((W - 80 - BCOLS * BC) / (BUNKERS - 1))
      const newBunkers = () => {
        bunkers.length = 0
        for (let i = 0; i < BUNKERS; i++) {
          const b = new Uint8Array(BCOLS * BROWS)
          for (let r = 0; r < BROWS; r++)
            for (let c = 0; c < BCOLS; c++) {
              let on = 1
              if (r === 0 && (c < 2 || c > BCOLS - 3)) on = 0
              if (r === 1 && (c < 1 || c > BCOLS - 2)) on = 0
              if (r >= BROWS - 2 && c >= 3 && c <= BCOLS - 4) on = 0
              b[r * BCOLS + c] = on
            }
          bunkers.push(b)
        }
      }
      const wave = () => {
        aliens = []
        for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) aliens.push({ c, r, alive: true })
        ox = 30
        oy = 84 + Math.min(level - 1, 4) * 16
        dir = 1
        pShots = []
        eShots = []
        enemyCd = 1
      }
      newBunkers()
      wave()

      const alive = () => aliens.filter((a) => a.alive)
      const spdNow = () => {
        const frac = 1 - alive().length / (COLS * ROWS)
        return (24 + level * 5) * dMul * (1 + 3.2 * Math.pow(frac, 1.6))
      }
      const aRect = (a: Alien) => ({ x: ox + a.c * SX + (CW - AW) / 2, y: oy + a.r * SY, w: AW, h: AH })
      const hitBunker = (x: number, y: number, erode: number): boolean => {
        if (y < BTOP || y > BTOP + BROWS * BC) return false
        for (let i = 0; i < BUNKERS; i++) {
          const bx0 = bunkerX(i)
          if (x < bx0 || x > bx0 + BCOLS * BC) continue
          const c = Math.floor((x - bx0) / BC)
          const r = Math.floor((y - BTOP) / BC)
          if (c < 0 || c >= BCOLS || r < 0 || r >= BROWS) continue
          if (!bunkers[i][r * BCOLS + c]) continue
          for (let dr = -erode; dr <= erode; dr++)
            for (let dc = -erode; dc <= erode; dc++) {
              const rr = r + dr
              const cc = c + dc
              if (rr >= 0 && rr < BROWS && cc >= 0 && cc < BCOLS && (Math.abs(dr) + Math.abs(dc) <= erode || st.rng() < 0.4))
                bunkers[i][rr * BCOLS + cc] = 0
            }
          return true
        }
        return false
      }
      const fire = () => {
        if (phase !== 'play' || fireCd > 0 || invuln > 1.0 || pShots.length >= 3) return
        pShots.push({ x: px, y: PY - 14 })
        fireCd = 0.34
        st.sfx.beep(880, 0.07, 'square', 0.04)
      }
      const begin = () => {
        if (phase === 'ready') phase = 'play'
      }
      const hurt = () => {
        lives--
        st.shake(9)
        st.sfx.beep(120, 0.4, 'sawtooth', 0.08)
        burst(parts, px, PY, 26, C.green, 240, 0.8, 4)
        if (lives <= 0) {
          phase = 'over'
          st.end(score, `Vague ${level}`)
        } else {
          invuln = 1.8
          eShots = []
        }
      }

      return {
        key(e, down) {
          const k = e.key.toLowerCase()
          if (k === 'arrowleft' || k === 'a' || k === 'q') keys.l = down
          else if (k === 'arrowright' || k === 'd') keys.r = down
          else if (k === ' ' || k === 'enter' || k === 'arrowup' || k === 'w' || k === 'z') {
            spaceHeld = down
            if (down) {
              if (phase === 'ready') begin()
              else fire()
            }
            return true
          } else {
            if (down && phase === 'ready' && isStartKey(e)) begin()
            return false
          }
          if (down) begin()
          return true
        },
        pointer(kind, p) {
          target = clamp(p.x, 24, W - 24)
          if (kind === 'down') {
            if (phase === 'ready') begin()
            firing = true
          } else if (kind === 'up') firing = false
        },
        update(dt) {
          t += dt
          stepParts(parts, dt)
          if (ufoMsg) {
            ufoMsg.t -= dt
            if (ufoMsg.t <= 0) ufoMsg = null
          }
          if (keys.l || keys.r) target = clamp(target + ((keys.r ? 1 : 0) - (keys.l ? 1 : 0)) * 420 * dt, 24, W - 24)
          px += (target - px) * Math.min(1, dt * 20)
          if (phase === 'clear') {
            clearT -= dt
            if (clearT <= 0) {
              level++
              newBunkers()
              wave()
              phase = 'play'
            }
            return
          }
          if (phase !== 'play') return
          fireCd = Math.max(0, fireCd - dt)
          invuln = Math.max(0, invuln - dt)
          if (firing || spaceHeld) fire()
          // flotte
          const sp = spdNow()
          animT += dt * (sp / 24)
          ox += dir * sp * dt
          const live = alive()
          let minC = COLS
          let maxC = 0
          let maxR = 0
          for (const a of live) {
            if (a.c < minC) minC = a.c
            if (a.c > maxC) maxC = a.c
            if (a.r > maxR) maxR = a.r
          }
          const left = ox + minC * SX
          const right = ox + maxC * SX + CW
          if (right > W - 10 && dir > 0) {
            dir = -1
            ox -= right - (W - 10)
            oy += 16
          } else if (left < 10 && dir < 0) {
            dir = 1
            ox += 10 - left
            oy += 16
          }
          // boucliers rongés par les envahisseurs qui descendent
          for (const a of live) {
            const r = aRect(a)
            if (r.y + r.h > BTOP) {
              for (let i = 0; i < BUNKERS; i++) {
                const bx0 = bunkerX(i)
                for (let rr = 0; rr < BROWS; rr++)
                  for (let cc = 0; cc < BCOLS; cc++) {
                    const cx = bx0 + cc * BC
                    const cy = BTOP + rr * BC
                    if (cx < r.x + r.w && cx + BC > r.x && cy < r.y + r.h && cy + BC > r.y) bunkers[i][rr * BCOLS + cc] = 0
                  }
              }
            }
            if (r.y + r.h >= PY - 8) {
              phase = 'over'
              st.shake(10)
              st.end(score, 'Les envahisseurs ont atterri')
              return
            }
          }
          // tirs ennemis
          enemyCd -= dt
          if (enemyCd <= 0 && live.length) {
            enemyCd = Math.max(0.3, (1.15 - level * 0.07) * dMul * (0.6 + st.rng() * 0.8)) / (diff === 'difficile' ? 1.2 : diff === 'facile' ? 0.85 : 1)
            if (eShots.length < 3 + Math.min(level, 3)) {
              const bottom: Alien[] = []
              for (let c = 0; c < COLS; c++) {
                let low: Alien | null = null
                for (const a of live) if (a.c === c && (!low || a.r > low.r)) low = a
                if (low) bottom.push(low)
              }
              const s = bottom[Math.floor(st.rng() * bottom.length)]
              const r = aRect(s)
              eShots.push({ x: r.x + r.w / 2, y: r.y + r.h })
            }
          }
          // soucoupe
          ufoCd -= dt
          if (!ufo && ufoCd <= 0) {
            const d = st.rng() < 0.5 ? 1 : -1
            ufo = { x: d > 0 ? -30 : W + 30, d, pts: [50, 100, 150, 300][Math.floor(st.rng() * 4)] }
            ufoCd = 18 + st.rng() * 10
          }
          if (ufo) {
            ufo.x += ufo.d * 120 * dt
            if (ufo.x < -50 || ufo.x > W + 50) ufo = null
          }
          // mes tirs
          const sv = 640
          for (const s of pShots) s.y -= sv * dt
          pShots = pShots.filter((s) => {
            if (s.y < 54) return false
            if (hitBunker(s.x, s.y, 1)) return false
            if (ufo && Math.abs(s.x - ufo.x) < 22 && Math.abs(s.y - 66) < 12) {
              score += ufo.pts
              st.score(score)
              burst(parts, ufo.x, 66, 22, C.red, 220, 0.7, 4)
              st.sfx.beep(700, 0.25, 'sawtooth', 0.07)
              ufoMsg = { x: ufo.x, y: 66, txt: `+${ufo.pts}`, t: 1 }
              ufo = null
              return false
            }
            for (const a of aliens) {
              if (!a.alive) continue
              const r = aRect(a)
              if (s.x > r.x && s.x < r.x + r.w && s.y > r.y && s.y < r.y + r.h) {
                a.alive = false
                score += a.r === 0 ? 30 : a.r <= 2 ? 20 : 10
                st.score(score)
                burst(parts, r.x + r.w / 2, r.y + r.h / 2, 12, ALIEN_COL[a.r === 0 ? 0 : a.r <= 2 ? 1 : 2], 170, 0.5, 3)
                st.sfx.beep(200 + a.r * 40, 0.1, 'square', 0.05)
                return false
              }
            }
            return true
          })
          // tirs ennemis : déplacement, collisions
          for (const s of eShots) s.y += (230 + level * 12) * dMul * dt
          eShots = eShots.filter((s) => {
            if (s.y > H) return false
            if (hitBunker(s.x, s.y + 8, 2)) return false
            if (invuln <= 0 && s.y > PY - 10 && s.y < PY + 12 && Math.abs(s.x - px) < 20) {
              hurt()
              return false
            }
            return true
          })
          if (phase === 'play' && !alive().length) {
            phase = 'clear'
            clearT = 1.6
            score += 200 * level
            st.score(score)
            st.sfx.beep(660, 0.12, 'triangle', 0.08)
            st.sfx.beep(990, 0.18, 'triangle', 0.08, 0.12)
          }
        },
        draw(g) {
          backdrop(g, W, H, C.purple)
          hud(g, W, `Score ${score}`, `Vague ${level}`, `Vies ${lives}`, 28)
          g.fillStyle = C.line
          g.fillRect(0, 52, W, 2)
          g.fillRect(0, PY + 22, W, 2)
          const fr = Math.floor(animT * 1.6) % 2
          for (const a of aliens) {
            if (!a.alive) continue
            const type = a.r === 0 ? 0 : a.r <= 2 ? 1 : 2
            const r = aRect(a)
            drawSprite(g, SPRITES[type][fr], r.x + r.w / 2, r.y, 3, ALIEN_COL[type])
          }
          // boucliers
          for (let i = 0; i < BUNKERS; i++) {
            const bx0 = bunkerX(i)
            g.fillStyle = '#3ddc97'
            for (let r = 0; r < BROWS; r++)
              for (let c = 0; c < BCOLS; c++) if (bunkers[i][r * BCOLS + c]) g.fillRect(bx0 + c * BC, BTOP + r * BC, BC - 0.5, BC - 0.5)
          }
          if (ufo) {
            glow(g, C.red, 12)
            fillRR(g, ufo.x - 20, 60, 40, 10, 5, C.red)
            fillRR(g, ufo.x - 11, 54, 22, 10, 5, '#ff8a95')
            noGlow(g)
            g.fillStyle = '#fff'
            for (let i = -1; i <= 1; i++) g.fillRect(ufo.x + i * 11 - 1.5, 63, 3, 3)
          }
          if (ufoMsg) txt(g, ufoMsg.txt, ufoMsg.x, ufoMsg.y - 14 - (1 - ufoMsg.t) * 12, 18, C.yellow, 'center', 800)
          g.fillStyle = C.yellow
          for (const s of pShots) g.fillRect(s.x - 1.5, s.y - 8, 3, 14)
          g.fillStyle = C.red
          for (const s of eShots) {
            g.fillRect(s.x - 1.5, s.y - 6, 3, 12)
            g.fillRect(s.x - 3, s.y - 2 + Math.sin(t * 30) * 2, 6, 2)
          }
          // vaisseau
          if (phase !== 'over' && (invuln <= 0 || Math.floor(t * 14) % 2 === 0)) {
            glow(g, C.green, 12)
            g.beginPath()
            g.moveTo(px - 20, PY + 14)
            g.lineTo(px - 20, PY + 2)
            g.lineTo(px - 5, PY)
            g.lineTo(px, PY - 12)
            g.lineTo(px + 5, PY)
            g.lineTo(px + 20, PY + 2)
            g.lineTo(px + 20, PY + 14)
            g.closePath()
            g.fillStyle = C.green
            g.fill()
            noGlow(g)
          }
          drawParts(g, parts)
          if (phase === 'clear') {
            fillRR(g, 90, 300, 300, 80, 16, 'rgba(61,220,151,0.95)')
            txt(g, `Vague ${level} détruite !`, W / 2, 340, 26, '#06281a', 'center', 800)
          }
          if (phase === 'ready')
            readyScreen(g, W, H, 'Envahisseurs', ['Prêt ?', 'Déplace-toi et tire sur la flotte'], t, 330)
          if (phase === 'over') {
            g.fillStyle = 'rgba(10,12,16,0.6)'
            g.fillRect(0, 0, W, H)
            txt(g, 'Fin de partie', W / 2, H / 2 - 12, 38, C.red)
            txt(g, `${score} points`, W / 2, H / 2 + 30, 22, C.text)
          }
        },
      }
    })
  },
}

void rint

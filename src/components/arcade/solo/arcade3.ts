// Réflexe, Vise, Clics, Taquin, Lights Out
import type { SoloGame } from './types'
import {
  C, backdrop, burst, circle, clamp, drawParts, easeOut, fillRR, glow, hud, lerp, noGlow, readyScreen,
  runGame, stepParts, strokeRR, txt, type G2, type Part,
} from './kit'

const isStartKey = (e: KeyboardEvent) =>
  e.key === ' ' || e.key === 'Enter' || e.key.startsWith('Arrow') || e.key.length === 1

const isModifier = (k: string) => k === 'Shift' || k === 'Control' || k === 'Alt' || k === 'Meta' || k === 'CapsLock' || k === 'Tab'

const plural = (n: number, s: string, p = s + 's') => (n > 1 ? p : s)

/* ====================================================================== */
/* RÉFLEXE                                                                 */
/* ====================================================================== */
export const reflexeGame: SoloGame = {
  id: 'reflexe',
  name: 'Réflexe',
  icon: '⚡',
  desc: 'L\'écran est rouge : attends. Dès qu\'il passe au vert, réagis le plus vite possible. 5 essais, ton score est la moyenne en millisecondes. Partir trop tôt annule l\'essai, tu le refais.',
  controls: 'Clic / toucher, ou n\'importe quelle touche (Espace, Entrée...)',
  kind: '2d',
  unit: 'ms',
  lowerIsBetter: true,
  maxScore: 5000,
  start(ctx) {
    const W = 480
    const H = 640
    return runGame(ctx, W, H, (st) => {
      const TRIES = 5
      const SLOW = 3000
      const diff = ctx.difficulty
      const wMin = diff === 'facile' ? 1.6 : diff === 'difficile' ? 0.8 : 1.2
      const wMax = diff === 'facile' ? 4.6 : diff === 'difficile' ? 3.4 : 4.0
      type Phase = 'ready' | 'wait' | 'go' | 'result' | 'early' | 'over'
      let phase: Phase = 'ready'
      const times: number[] = []
      let waitT = 0
      let goAt = 0
      let phT = 0
      let last = 0
      let lastSlow = false
      let t = 0

      const mean = () => (times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0)
      const startWait = () => {
        phase = 'wait'
        phT = 0
        waitT = wMin + st.rng() * (wMax - wMin)
      }
      const act = () => {
        if (st.over) return
        if (phase === 'ready') {
          startWait()
        } else if (phase === 'wait') {
          phase = 'early'
          phT = 0
          st.sfx.beep(160, 0.25, 'sawtooth', 0.06)
        } else if (phase === 'go') {
          const rt = Math.round(performance.now() - goAt)
          record(clamp(rt, 1, SLOW), false)
        } else if (phase === 'result') {
          if (phT > 0.35) startWait()
        } else if (phase === 'early') {
          if (phT > 0.5) startWait()
        }
      }
      const record = (rt: number, slow: boolean) => {
        last = rt
        lastSlow = slow
        times.push(rt)
        st.score(mean())
        st.sfx.beep(rt < 250 ? 880 : 620, 0.08, 'triangle', 0.07)
        phT = 0
        if (times.length >= TRIES) {
          phase = 'over'
          const best = Math.min(...times)
          st.end(mean(), `Meilleur essai ${best} ms`)
        } else {
          phase = 'result'
        }
      }

      return {
        key(e, down) {
          if (!down || e.repeat) return false
          if (isModifier(e.key)) return false
          act()
          return e.key === ' ' || e.key.startsWith('Arrow') || e.key === 'Enter'
        },
        pointer(kind) {
          if (kind === 'down') act()
        },
        onPause() {
          if (phase === 'wait') startWait()
          else if (phase === 'go') startWait()
        },
        update(dt) {
          t += dt
          phT += dt
          if (phase === 'wait') {
            if (phT >= waitT) {
              phase = 'go'
              phT = 0
              goAt = performance.now()
              st.sfx.beep(740, 0.07, 'square', 0.05)
            }
          } else if (phase === 'go') {
            if (performance.now() - goAt > SLOW) record(SLOW, true)
          } else if (phase === 'result') {
            if (phT > 1.6) startWait()
          } else if (phase === 'early') {
            if (phT > 1.5) startWait()
          }
        },
        draw(g) {
          let bg = '#14171d'
          if (phase === 'wait') bg = '#a82a3a'
          else if (phase === 'go') bg = '#23b573'
          else if (phase === 'early') bg = '#b07a1c'
          else if (phase === 'result' || phase === 'over') bg = '#1d2a4a'
          g.fillStyle = bg
          g.fillRect(0, 0, W, H)
          if (phase === 'ready') backdrop(g, W, H, C.red)

          // points d'essais
          for (let i = 0; i < TRIES; i++) {
            const cx = W / 2 + (i - (TRIES - 1) / 2) * 34
            const done = i < times.length
            circle(g, cx, 40, 9, done ? C.yellow : 'rgba(255,255,255,0.22)')
          }
          const essai = Math.min(TRIES, times.length + (phase === 'result' || phase === 'over' ? 0 : 1))
          txt(g, `Essai ${essai} / ${TRIES}`, W / 2, 78, 18, 'rgba(255,255,255,0.85)', 'center', 700)

          if (phase === 'wait') {
            txt(g, 'Attends...', W / 2, H / 2 - 10, 54, '#fff')
            txt(g, 'Ne bouge pas avant le vert', W / 2, H / 2 + 44, 18, 'rgba(255,255,255,0.8)', 'center', 600)
          } else if (phase === 'go') {
            const k = 1 + Math.sin(phT * 18) * 0.02
            g.save()
            g.translate(W / 2, H / 2)
            g.scale(k, k)
            txt(g, 'MAINTENANT !', 0, -10, 56, '#0b1a12')
            txt(g, 'Clique ou appuie', 0, 44, 18, 'rgba(11,26,18,0.8)', 'center', 700)
            g.restore()
          } else if (phase === 'early') {
            txt(g, 'Trop tôt !', W / 2, H / 2 - 10, 54, '#fff')
            txt(g, 'Cet essai est à refaire', W / 2, H / 2 + 44, 18, 'rgba(255,255,255,0.9)', 'center', 600)
          } else if (phase === 'result' || phase === 'over') {
            txt(g, `${last} ms`, W / 2, H / 2 - 30, 72, '#fff', 'center', 800)
            txt(g, lastSlow ? 'Trop lent...' : last < 200 ? 'Éclair !' : last < 300 ? 'Très bien' : last < 450 ? 'Correct' : 'Tu peux faire mieux', W / 2, H / 2 + 28, 22, C.yellow)
            if (phase === 'result') txt(g, 'Touche pour continuer', W / 2, H / 2 + 76, 16, 'rgba(255,255,255,0.7)', 'center', 600)
          }

          // liste des essais
          if (phase !== 'ready' && times.length) {
            const y0 = H - 40 - times.length * 24
            times.forEach((v, i) => {
              txt(g, `Essai ${i + 1}`, W / 2 - 70, y0 + i * 24, 16, 'rgba(255,255,255,0.7)', 'left', 600)
              txt(g, `${v} ms`, W / 2 + 70, y0 + i * 24, 16, '#fff', 'right', 700)
            })
          }
          if (phase === 'over') {
            g.fillStyle = 'rgba(10,12,16,0.55)'
            g.fillRect(0, 0, W, H)
            txt(g, 'Moyenne', W / 2, H / 2 - 50, 24, C.dim)
            txt(g, `${mean()} ms`, W / 2, H / 2 + 4, 64, C.yellow, 'center', 800)
            txt(g, `Meilleur essai : ${Math.min(...times)} ms`, W / 2, H / 2 + 56, 18, C.text, 'center', 600)
          }
          if (phase === 'ready') {
            readyScreen(g, W, H, 'Réflexe', ['5 essais', 'Attends le vert, puis réagis !', 'Partir trop tôt = essai refait'], t, 300)
          }
        },
      }
    })
  },
}

/* ====================================================================== */
/* VISE                                                                    */
/* ====================================================================== */
type Target = { x: number; y: number; r0: number; age: number; life: number }

export const viseGame: SoloGame = {
  id: 'vise',
  name: 'Vise',
  icon: '🎯',
  desc: 'Des cibles apparaissent et rétrécissent. Touche-les avant qu\'elles disparaissent : 100 points chacune. Un tir dans le vide ou une cible ratée coûte 25 points. 30 cibles au total.',
  controls: 'Clic / toucher sur la cible, ou flèches / ZQSD pour viser et Espace / Entrée pour tirer',
  kind: '2d',
  unit: 'pts',
  maxScore: 3500,
  start(ctx) {
    const W = 480
    const H = 640
    return runGame(ctx, W, H, (st) => {
      const TOTAL = 30
      const PEN = 25
      const diff = ctx.difficulty
      const life0 = diff === 'facile' ? 2.0 : diff === 'difficile' ? 1.1 : 1.5
      const life1 = diff === 'facile' ? 1.3 : diff === 'difficile' ? 0.7 : 0.95
      const rad0 = diff === 'facile' ? 40 : diff === 'difficile' ? 28 : 34
      const maxAlive = diff === 'difficile' ? 2 : 1
      let phase: 'ready' | 'play' | 'over' = 'ready'
      const targets: Target[] = []
      let spawned = 0
      let hits = 0
      let misses = 0 // cibles expirées
      let stray = 0 // tirs dans le vide
      let spawnT = 0.4
      let t = 0
      let cx = W / 2
      let cy = H / 2
      const keys = new Set<string>()
      const parts: Part[] = []
      const pops: { x: number; y: number; t: number; s: string; c: string }[] = []

      const score = () => Math.max(0, hits * 100 - (misses + stray) * PEN)
      const radius = (tg: Target) => tg.r0 * (0.5 + 0.5 * (1 - tg.age / tg.life))
      const begin = () => {
        if (phase === 'ready') phase = 'play'
      }
      const penalty = (x: number, y: number) => {
        pops.push({ x, y, t: 0.7, s: `-${PEN}`, c: C.red })
        st.score(score())
      }
      const fire = (x: number, y: number) => {
        if (phase !== 'play') return
        let best = -1
        let bd = 1e9
        targets.forEach((tg, i) => {
          const d = Math.hypot(x - tg.x, y - tg.y)
          if (d <= radius(tg) + 6 && d < bd) {
            bd = d
            best = i
          }
        })
        if (best >= 0) {
          const tg = targets[best]
          targets.splice(best, 1)
          hits++
          st.score(score())
          st.sfx.beep(600 + Math.min(hits, 30) * 14, 0.07, 'square', 0.06)
          burst(parts, tg.x, tg.y, 14, C.red, 190, 0.5, 4)
          pops.push({ x: tg.x, y: tg.y - 20, t: 0.6, s: '+100', c: C.yellow })
          checkEnd()
        } else {
          stray++
          st.sfx.beep(150, 0.12, 'sawtooth', 0.05)
          st.shake(3, 0.12)
          penalty(x, y - 16)
        }
      }
      const checkEnd = () => {
        if (phase !== 'play') return
        if (spawned >= TOTAL && targets.length === 0) {
          phase = 'over'
          st.sfx.beep(440, 0.3, 'triangle', 0.08)
          st.end(score(), `${hits}/${TOTAL} cibles touchées · ${(misses + stray) * PEN} pts de pénalité`)
        }
      }
      const spawn = () => {
        const m = 56
        let x = 0
        let y = 0
        for (let k = 0; k < 12; k++) {
          x = m + st.rng() * (W - 2 * m)
          y = 120 + st.rng() * (H - 120 - m)
          if (targets.every((o) => Math.hypot(o.x - x, o.y - y) > 110)) break
        }
        const pr = spawned / (TOTAL - 1)
        targets.push({ x, y, r0: rad0 * lerp(1.1, 0.8, pr), age: 0, life: lerp(life0, life1, pr) })
        spawned++
        st.sfx.beep(330, 0.03, 'sine', 0.03)
      }

      return {
        key(e, down) {
          const k = e.key.toLowerCase()
          const dirKey = k.startsWith('arrow') || 'zqsdaw'.includes(k)
          if (k.length === 1 && !dirKey && k !== ' ') {
            if (down && !e.repeat) begin()
            return false
          }
          if (down && phase === 'ready') {
            if (!e.repeat && isStartKey(e)) begin()
            return k === ' ' || k.startsWith('arrow')
          }
          if (k === ' ' || k === 'enter') {
            if (down && !e.repeat) fire(cx, cy)
            return true
          }
          if (dirKey) {
            if (down) keys.add(k)
            else keys.delete(k)
            return true
          }
          return false
        },
        pointer(kind, p) {
          if (kind === 'move') {
            cx = clamp(p.x, 0, W)
            cy = clamp(p.y, 0, H)
            return
          }
          if (kind !== 'down') return
          cx = clamp(p.x, 0, W)
          cy = clamp(p.y, 0, H)
          if (phase === 'ready') {
            begin()
            return
          }
          fire(p.x, p.y)
        },
        onPause() {
          keys.clear()
        },
        update(dt) {
          t += dt
          stepParts(parts, dt, 200)
          for (let i = pops.length - 1; i >= 0; i--) {
            pops[i].t -= dt
            if (pops[i].t <= 0) pops.splice(i, 1)
          }
          if (phase === 'play') {
            const sp = 320
            let dx = 0
            let dy = 0
            if (keys.has('arrowleft') || keys.has('q') || keys.has('a')) dx -= 1
            if (keys.has('arrowright') || keys.has('d')) dx += 1
            if (keys.has('arrowup') || keys.has('z') || keys.has('w')) dy -= 1
            if (keys.has('arrowdown') || keys.has('s')) dy += 1
            cx = clamp(cx + dx * sp * dt, 0, W)
            cy = clamp(cy + dy * sp * dt, 0, H)
            for (let i = targets.length - 1; i >= 0; i--) {
              const tg = targets[i]
              tg.age += dt
              if (tg.age >= tg.life) {
                targets.splice(i, 1)
                misses++
                st.sfx.beep(130, 0.15, 'sawtooth', 0.05)
                penalty(tg.x, tg.y)
              }
            }
            spawnT -= dt
            if (spawnT <= 0 && spawned < TOTAL && targets.length < maxAlive) {
              spawn()
              spawnT = 0.15 + st.rng() * 0.35
            }
            checkEnd()
          }
        },
        draw(g) {
          backdrop(g, W, H, C.red)
          hud(g, W, `Score ${score()}`, '', `Cibles ${Math.min(spawned, TOTAL)}/${TOTAL}`, 28)
          fillRR(g, 16, 52, W - 32, 8, 4, C.panel3)
          fillRR(g, 16, 52, Math.max(8, (W - 32) * (Math.min(hits + misses, TOTAL) / TOTAL)), 8, 4, C.blue)
          for (const tg of targets) {
            const r = radius(tg)
            const k = clamp(1 - tg.age / tg.life, 0, 1)
            const warn = k < 0.3
            g.globalAlpha = clamp(tg.age * 8, 0.2, 1)
            glow(g, warn ? C.orange : C.red, 14)
            circle(g, tg.x, tg.y, r, warn ? C.orange : C.red)
            noGlow(g)
            circle(g, tg.x, tg.y, r * 0.68, '#f4efe6')
            circle(g, tg.x, tg.y, r * 0.38, warn ? C.orange : C.red)
            circle(g, tg.x, tg.y, r * 0.12, '#f4efe6')
            g.globalAlpha = 1
          }
          drawParts(g, parts)
          for (const p of pops) {
            g.globalAlpha = clamp(p.t * 2.5, 0, 1)
            txt(g, p.s, p.x, p.y - (0.7 - p.t) * 40, 22, p.c, 'center', 800)
            g.globalAlpha = 1
          }
          // réticule
          if (phase !== 'over') {
            g.strokeStyle = C.cyan
            g.lineWidth = 2
            g.beginPath()
            g.arc(cx, cy, 14, 0, Math.PI * 2)
            g.moveTo(cx - 22, cy)
            g.lineTo(cx - 8, cy)
            g.moveTo(cx + 8, cy)
            g.lineTo(cx + 22, cy)
            g.moveTo(cx, cy - 22)
            g.lineTo(cx, cy - 8)
            g.moveTo(cx, cy + 8)
            g.lineTo(cx, cy + 22)
            g.stroke()
          }
          if (phase === 'ready') readyScreen(g, W, H, 'Vise', ['30 cibles', '+100 par cible, -25 par erreur', 'Flèches + Espace ou clic'], t, 340)
          if (phase === 'over') {
            g.fillStyle = 'rgba(10,12,16,0.6)'
            g.fillRect(0, 0, W, H)
            txt(g, 'Terminé !', W / 2, H / 2 - 40, 38, C.yellow)
            txt(g, `${hits} cible${hits > 1 ? 's' : ''} sur ${TOTAL}`, W / 2, H / 2 + 4, 22, C.text)
            txt(g, `Score ${score()}`, W / 2, H / 2 + 40, 26, C.text)
          }
        },
      }
    })
  },
}

/* ====================================================================== */
/* CLICS                                                                   */
/* ====================================================================== */
export const clicsGame: SoloGame = {
  id: 'clics',
  name: 'Clics',
  icon: '👆',
  desc: 'Clique, touche ou tape sur une touche le plus de fois possible en 10 secondes. Le premier clic lance le chrono. Score = nombre de clics.',
  controls: 'Clic / toucher n\'importe où, ou n\'importe quelle touche (Espace, Entrée...) ; plusieurs doigts acceptés',
  kind: '2d',
  unit: 'clics',
  maxScore: 120,
  start(ctx) {
    const W = 480
    const H = 640
    return runGame(ctx, W, H, (st) => {
      const DUR = 10
      let phase: 'ready' | 'play' | 'over' = 'ready'
      let clicks = 0
      let playT = 0
      let t = 0
      let pulse = 0
      const parts: Part[] = []
      const recent: number[] = []

      const tap = (x: number, y: number) => {
        if (phase === 'over') return
        if (phase === 'ready') phase = 'play'
        clicks++
        st.score(clicks)
        pulse = 1
        recent.push(playT)
        st.sfx.beep(380 + (clicks % 12) * 25, 0.025, 'square', 0.025)
        burst(parts, x, y, 3, C.cyan, 140, 0.35, 3)
      }
      const cps = () => (playT > 0.3 ? clicks / Math.min(playT, DUR) : 0)

      return {
        key(e, down) {
          if (!down || e.repeat) return false
          if (isModifier(e.key)) return false
          tap(W / 2, 330)
          return e.key === ' ' || e.key.startsWith('Arrow') || e.key === 'Enter'
        },
        pointer(kind, p) {
          if (kind === 'down') tap(p.x, p.y)
        },
        update(dt) {
          t += dt
          pulse = Math.max(0, pulse - dt * 7)
          stepParts(parts, dt, 0)
          while (recent.length && playT - recent[0] > 1) recent.shift()
          if (phase === 'play') {
            playT += dt
            if (playT >= DUR) {
              playT = DUR
              phase = 'over'
              st.sfx.beep(330, 0.3, 'triangle', 0.08)
              st.end(clicks, `${(clicks / DUR).toFixed(1)} clics par seconde`)
            }
          }
        },
        draw(g) {
          backdrop(g, W, H, C.cyan)
          const left = Math.max(0, DUR - playT)
          hud(g, W, `Clics ${clicks}`, '', `${left.toFixed(1)} s`, 28)
          fillRR(g, 16, 52, W - 32, 10, 5, C.panel3)
          if (left > 0) fillRR(g, 16, 52, Math.max(10, (W - 32) * (left / DUR)), 10, 5, left < 3 ? C.red : C.cyan)
          // gros bouton
          const r = 130 - pulse * 10
          glow(g, C.cyan, 24 + pulse * 20)
          circle(g, W / 2, 330, r, pulse > 0.2 ? C.cyan : '#2a8c99')
          noGlow(g)
          circle(g, W / 2, 330, r - 14, '#14171d')
          txt(g, String(clicks), W / 2, 320, 84, C.text, 'center', 800)
          txt(g, clicks === 1 ? 'clic' : 'clics', W / 2, 382, 20, C.dim, 'center', 600)
          txt(g, `${cps().toFixed(1)} clics / s`, W / 2, 520, 22, C.text, 'center', 700)
          txt(g, `Dernière seconde : ${recent.length}`, W / 2, 556, 16, C.dim, 'center', 600)
          drawParts(g, parts)
          if (phase === 'ready') readyScreen(g, W, H, 'Clics', ['10 secondes', 'Le premier clic lance le chrono'], t, 330)
          if (phase === 'over') {
            g.fillStyle = 'rgba(10,12,16,0.6)'
            g.fillRect(0, 0, W, H)
            txt(g, 'Temps écoulé !', W / 2, H / 2 - 20, 38, C.yellow)
            txt(g, `${clicks} clic${clicks > 1 ? 's' : ''}`, W / 2, H / 2 + 26, 28, C.text)
          }
        },
      }
    })
  },
}

/* ====================================================================== */
/* TAQUIN                                                                  */
/* ====================================================================== */
export const taquinGame: SoloGame = {
  id: 'taquin',
  name: 'Taquin',
  icon: '🔢',
  desc: 'Remets les tuiles de 1 à 15 dans l\'ordre, la case vide en bas à droite. Même mélange pour tous les joueurs de la partie. Score = temps en secondes, le plus bas gagne.',
  controls: 'Clic / toucher sur une tuile (une ligne entière peut glisser), ou flèches / ZQSD : la tuile glisse dans la direction choisie',
  kind: '2d',
  unit: 's',
  lowerIsBetter: true,
  maxScore: 3600,
  start(ctx) {
    const W = 480
    const H = 640
    return runGame(ctx, W, H, (st) => {
      const N = 4
      const CELL = 104
      const BX = (W - N * CELL) / 2
      const BY = 150
      const diff = ctx.difficulty
      const steps = diff === 'facile' ? 30 : diff === 'difficile' ? 400 : 150
      // mélange par coups légaux depuis l'état résolu => toujours résoluble
      const grid: number[] = Array.from({ length: N * N }, (_, i) => (i + 1) % (N * N))
      let blank = N * N - 1
      const solved = () => grid.every((v, i) => v === (i + 1) % (N * N))
      {
        let prev = -1
        let n = 0
        while (n < steps || solved()) {
          const br = Math.floor(blank / N)
          const bc = blank % N
          const nb: number[] = []
          if (br > 0) nb.push(blank - N)
          if (br < N - 1) nb.push(blank + N)
          if (bc > 0) nb.push(blank - 1)
          if (bc < N - 1) nb.push(blank + 1)
          const opts = nb.filter((x) => x !== prev)
          const pick = opts[Math.floor(st.rng() * opts.length)]
          grid[blank] = grid[pick]
          grid[pick] = 0
          prev = blank
          blank = pick
          n++
        }
      }
      // positions affichées (animées)
      const pos: { x: number; y: number }[] = Array.from({ length: N * N }, () => ({ x: 0, y: 0 }))
      const cellPos = (i: number) => ({ x: BX + (i % N) * CELL, y: BY + Math.floor(i / N) * CELL })
      grid.forEach((v, i) => {
        if (v) pos[v] = cellPos(i)
      })
      let phase: 'ready' | 'play' | 'over' = 'ready'
      let moves = 0
      let playT = 0
      let t = 0
      let finalT = 0

      const begin = () => {
        if (phase === 'ready') phase = 'play'
      }
      const secs = () => Math.min(3600, Math.max(1, Math.round(finalT || playT)))
      // fait glisser la tuile en `idx` (et celles entre elle et la case vide) vers la case vide
      const slide = (idx: number) => {
        if (phase !== 'play') return false
        const br = Math.floor(blank / N)
        const bc = blank % N
        const r = Math.floor(idx / N)
        const c = idx % N
        if (idx === blank || (r !== br && c !== bc)) return false
        const step = r === br ? (c < bc ? 1 : -1) : r < br ? N : -N
        // on déplace depuis la case vide vers idx
        let cur = blank
        const dist = r === br ? Math.abs(c - bc) : Math.abs(r - br)
        for (let k = 0; k < dist; k++) {
          const from = cur - step
          grid[cur] = grid[from]
          cur = from
        }
        grid[idx] = 0
        blank = idx
        moves++
        st.sfx.beep(260 + Math.min(moves, 60) * 3, 0.03, 'triangle', 0.04)
        if (solved()) {
          phase = 'over'
          finalT = playT
          st.sfx.beep(660, 0.12, 'triangle', 0.08)
          st.sfx.beep(880, 0.2, 'triangle', 0.08, 0.12)
          const s = secs()
          st.score(s)
          st.end(s, `${moves} déplacement${moves > 1 ? 's' : ''}`, 1100)
        }
        return true
      }
      const dirMove = (dr: number, dc: number) => {
        // la tuile glisse dans la direction (dr,dc) : elle se trouve à l'opposé de la case vide
        const br = Math.floor(blank / N)
        const bc = blank % N
        const r = br - dr
        const c = bc - dc
        if (r < 0 || r >= N || c < 0 || c >= N) return
        slide(r * N + c)
      }

      return {
        key(e, down) {
          if (!down) return false
          const k = e.key.toLowerCase()
          const dirs: Record<string, [number, number]> = {
            arrowleft: [0, -1], q: [0, -1], a: [0, -1],
            arrowright: [0, 1], d: [0, 1],
            arrowup: [-1, 0], z: [-1, 0], w: [-1, 0],
            arrowdown: [1, 0], s: [1, 0],
          }
          if (phase === 'ready') {
            if (!e.repeat && isStartKey(e)) begin()
            return k === ' ' || k.startsWith('arrow')
          }
          const d = dirs[k]
          if (d) {
            dirMove(d[0], d[1])
            return true
          }
          return false
        },
        pointer(kind, p) {
          if (kind !== 'down') return
          if (phase === 'ready') {
            begin()
            return
          }
          const c = Math.floor((p.x - BX) / CELL)
          const r = Math.floor((p.y - BY) / CELL)
          if (c < 0 || c >= N || r < 0 || r >= N) return
          slide(r * N + c)
        },
        update(dt) {
          t += dt
          if (phase === 'play') {
            playT += dt
            if (playT >= 3600) {
              phase = 'over'
              finalT = 3600
              st.end(3600, 'Temps maximum atteint')
            }
          }
          const k = Math.min(1, dt * 18)
          grid.forEach((v, i) => {
            if (!v) return
            const tp = cellPos(i)
            pos[v].x += (tp.x - pos[v].x) * k
            pos[v].y += (tp.y - pos[v].y) * k
          })
        },
        draw(g) {
          backdrop(g, W, H, C.purple)
          const shown = phase === 'over' ? finalT : playT
          hud(g, W, `Temps ${Math.floor(shown)} s`, '', `Coups ${moves}`, 28)
          txt(g, 'Ordonne les tuiles de 1 à 15', W / 2, 78, 18, C.dim, 'center', 600)
          fillRR(g, BX - 10, BY - 10, N * CELL + 20, N * CELL + 20, 18, C.panel)
          strokeRR(g, BX - 10, BY - 10, N * CELL + 20, N * CELL + 20, 18, C.line, 2)
          // case vide
          const bp = cellPos(blank)
          fillRR(g, bp.x + 5, bp.y + 5, CELL - 10, CELL - 10, 12, 'rgba(255,255,255,0.04)')
          grid.forEach((v, i) => {
            if (!v) return
            const p = pos[v]
            const ok = v === i + 1
            fillRR(g, p.x + 5, p.y + 5, CELL - 10, CELL - 10, 12, ok ? '#2a6b52' : C.panel3)
            strokeRR(g, p.x + 5, p.y + 5, CELL - 10, CELL - 10, 12, ok ? C.green : C.purple, 2)
            txt(g, String(v), p.x + CELL / 2, p.y + CELL / 2 + 2, 40, ok ? '#e8fff4' : C.text, 'center', 800)
          })
          const okCount = grid.filter((v, i) => v && v === i + 1).length
          txt(g, `${okCount} / 15 en place`, W / 2, BY + N * CELL + 44, 18, C.text, 'center', 700)
          txt(g, 'Clic sur une tuile ou flèches', W / 2, BY + N * CELL + 76, 16, C.dim, 'center', 600)
          if (phase === 'ready') readyScreen(g, W, H, 'Taquin', ['Le chrono démarre tout de suite', 'Glisse les tuiles vers la case vide'], t, 330)
          if (phase === 'over') {
            g.fillStyle = 'rgba(10,12,16,0.6)'
            g.fillRect(0, 0, W, H)
            txt(g, 'Résolu !', W / 2, H / 2 - 30, 40, C.yellow)
            txt(g, `${secs()} s · ${moves} coups`, W / 2, H / 2 + 20, 24, C.text)
          }
        },
      }
    })
  },
}

/* ====================================================================== */
/* LIGHTS OUT                                                              */
/* ====================================================================== */
export const lightsGame: SoloGame = {
  id: 'lights',
  name: 'Lights',
  icon: '💡',
  desc: 'Éteins toutes les lumières de la grille 5x5. Chaque case touchée inverse son état et celui de ses 4 voisines. Le puzzle vient d\'un mélange par coups, il a toujours une solution. Score = nombre de coups, le plus bas gagne.',
  controls: 'Clic / toucher sur une case, ou flèches / ZQSD pour déplacer le curseur et Espace / Entrée pour jouer',
  kind: '2d',
  unit: 'coups',
  lowerIsBetter: true,
  maxScore: 200,
  start(ctx) {
    const W = 480
    const H = 640
    return runGame(ctx, W, H, (st) => {
      const N = 5
      const CELL = 84
      const BX = (W - N * CELL) / 2
      const BY = 130
      const diff = ctx.difficulty
      const scrambles = diff === 'facile' ? 4 : diff === 'difficile' ? 13 : 8
      const on: boolean[] = Array(N * N).fill(false)
      const press = (i: number, arr: boolean[]) => {
        const r = Math.floor(i / N)
        const c = i % N
        arr[i] = !arr[i]
        if (r > 0) arr[i - N] = !arr[i - N]
        if (r < N - 1) arr[i + N] = !arr[i + N]
        if (c > 0) arr[i - 1] = !arr[i - 1]
        if (c < N - 1) arr[i + 1] = !arr[i + 1]
      }
      // mélange : on appuie sur des cases distinctes depuis la grille éteinte => résoluble en <= scrambles coups
      {
        let tries = 0
        do {
          on.fill(false)
          const idx = Array.from({ length: N * N }, (_, i) => i)
          for (let i = idx.length - 1; i > 0; i--) {
            const j = Math.floor(st.rng() * (i + 1))
            const tmp = idx[i]
            idx[i] = idx[j]
            idx[j] = tmp
          }
          for (let k = 0; k < scrambles; k++) press(idx[k], on)
          tries++
        } while (!on.some((v) => v) && tries < 20)
        if (!on.some((v) => v)) press(12, on)
      }
      const anim: number[] = on.map((v) => (v ? 1 : 0))
      let phase: 'ready' | 'play' | 'over' = 'ready'
      let moves = 0
      let cur = 12
      let t = 0
      let flash: { i: number; t: number } | null = null

      const begin = () => {
        if (phase === 'ready') phase = 'play'
      }
      const play = (i: number) => {
        if (phase !== 'play') return
        press(i, on)
        moves++
        cur = i
        flash = { i, t: 0.3 }
        st.score(moves)
        st.sfx.beep(300 + on.filter((v) => v).length * 20, 0.05, 'triangle', 0.05)
        if (!on.some((v) => v)) {
          phase = 'over'
          st.sfx.beep(660, 0.12, 'triangle', 0.08)
          st.sfx.beep(880, 0.2, 'triangle', 0.08, 0.12)
          st.end(moves, `${moves} coup${moves > 1 ? 's' : ''} (solution possible en ${scrambles} ou moins)`, 1000)
        } else if (moves >= 200) {
          phase = 'over'
          st.end(200, 'Limite de coups atteinte', 900)
        }
      }

      return {
        key(e, down) {
          if (!down) return false
          const k = e.key.toLowerCase()
          if (phase === 'ready') {
            if (!e.repeat && isStartKey(e)) begin()
            return k === ' ' || k.startsWith('arrow')
          }
          const r = Math.floor(cur / N)
          const c = cur % N
          if (k === 'arrowleft' || k === 'q' || k === 'a') cur = r * N + Math.max(0, c - 1)
          else if (k === 'arrowright' || k === 'd') cur = r * N + Math.min(N - 1, c + 1)
          else if (k === 'arrowup' || k === 'z' || k === 'w') cur = Math.max(0, r - 1) * N + c
          else if (k === 'arrowdown' || k === 's') cur = Math.min(N - 1, r + 1) * N + c
          else if (k === ' ' || k === 'enter') {
            if (!e.repeat) play(cur)
          } else return false
          return true
        },
        pointer(kind, p) {
          const c = Math.floor((p.x - BX) / CELL)
          const r = Math.floor((p.y - BY) / CELL)
          const inside = c >= 0 && c < N && r >= 0 && r < N
          if (kind === 'move') {
            if (inside && phase === 'play') cur = r * N + c
            return
          }
          if (kind !== 'down') return
          if (phase === 'ready') {
            begin()
            return
          }
          if (inside) play(r * N + c)
        },
        update(dt) {
          t += dt
          if (flash) {
            flash.t -= dt
            if (flash.t <= 0) flash = null
          }
          const k = Math.min(1, dt * 14)
          for (let i = 0; i < on.length; i++) anim[i] += ((on[i] ? 1 : 0) - anim[i]) * k
        },
        draw(g) {
          backdrop(g, W, H, C.yellow)
          const lit = on.filter((v) => v).length
          hud(g, W, `Coups ${moves}`, '', `Allumées ${lit}`, 28)
          txt(g, 'Éteins toutes les lumières', W / 2, 78, 18, C.dim, 'center', 600)
          fillRR(g, BX - 10, BY - 10, N * CELL + 20, N * CELL + 20, 18, C.panel)
          strokeRR(g, BX - 10, BY - 10, N * CELL + 20, N * CELL + 20, 18, C.line, 2)
          for (let i = 0; i < N * N; i++) {
            const x = BX + (i % N) * CELL
            const y = BY + Math.floor(i / N) * CELL
            const a = anim[i]
            if (a > 0.05) glow(g, C.yellow, 18 * a)
            fillRR(g, x + 5, y + 5, CELL - 10, CELL - 10, 14, a > 0.5 ? C.yellow : C.panel3)
            noGlow(g)
            if (a > 0.05 && a <= 0.5) {
              g.globalAlpha = a * 2
              fillRR(g, x + 5, y + 5, CELL - 10, CELL - 10, 14, C.yellow)
              g.globalAlpha = 1
            }
            if (a > 0.5) fillRR(g, x + 18, y + 14, CELL - 36, 10, 5, 'rgba(255,255,255,0.35)')
            if (flash && flash.i === i) {
              g.globalAlpha = flash.t / 0.3
              strokeRR(g, x + 2, y + 2, CELL - 4, CELL - 4, 16, '#fff', 3)
              g.globalAlpha = 1
            }
          }
          if (phase === 'play') {
            const x = BX + (cur % N) * CELL
            const y = BY + Math.floor(cur / N) * CELL
            strokeRR(g, x + 3, y + 3, CELL - 6, CELL - 6, 15, C.cyan, 3)
          }
          txt(g, `Solution possible en ${scrambles} coups ou moins`, W / 2, BY + N * CELL + 46, 16, C.dim, 'center', 600)
          txt(g, 'Clic sur une case ou flèches + Espace', W / 2, BY + N * CELL + 76, 16, C.dim, 'center', 600)
          if (phase === 'ready') readyScreen(g, W, H, 'Lights', ['Éteins toutes les lumières', 'Une case inverse aussi ses 4 voisines'], t, 330)
          if (phase === 'over') {
            g.fillStyle = 'rgba(10,12,16,0.6)'
            g.fillRect(0, 0, W, H)
            txt(g, lit === 0 ? 'Tout est éteint !' : 'Trop de coups', W / 2, H / 2 - 30, 38, C.yellow)
            txt(g, `${moves} coup${moves > 1 ? 's' : ''}`, W / 2, H / 2 + 20, 26, C.text)
          }
        },
      }
    })
  },
}

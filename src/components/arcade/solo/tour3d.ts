// Tour 3D : empile des blocs oscillants (type Stack). Le dépassement est coupé, un pose parfait enchaîne un combo.
import { chip, clamp, compose, damp, hsl, makeDome, mix3, mulTo, newMat, runShell, txt, MeshBuilder, type Impl, type MakeImpl, type Shell, type Vec3 } from './shell3d'
import type { SoloGame } from './types'

const H = 0.5 // épaisseur d'un étage
const MAX_SCORE = 400

const CFG = {
  facile: { w0: 3.5, v0: 2.7, tol: 0.2, amp: 2.5 },
  normal: { w0: 3.1, v0: 3.2, tol: 0.15, amp: 2.6 },
  difficile: { w0: 2.8, v0: 3.7, tol: 0.11, amp: 2.7 },
} as const

type Floor = { cx: number; cz: number; w: number; d: number; hue: number; glow: number }
type Debris = { x: number; y: number; z: number; w: number; d: number; vx: number; vy: number; vz: number; rx: number; rz: number; vrx: number; vrz: number; hue: number }
type Spark = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number }
type Pulse = { cx: number; cy: number; cz: number; w: number; d: number; t: number }

const hueOf = (i: number) => (0.56 + i * 0.021) % 1
const blockCol = (hue: number): Vec3 => hsl(hue, 0.66, 0.6)
const tri = (p: number) => {
  const q = ((((p + 1) % 4) + 4) % 4) - 1
  return q <= 1 ? q : 2 - q
}

const make: MakeImpl = (sh: Shell): Impl => {
  const R = sh.R
  const cfg = CFG[sh.ctx.difficulty] ?? CFG.normal

  const unit = new MeshBuilder()
  unit.box(0, 0, 0, 0.5, 0.5, 0.5, [1, 1, 1], 2)
  const mBox = R.mesh(unit)
  const rim = new MeshBuilder()
  rim.box(0, 0, 0, 0.506, 0.5, 0.506, [1, 1, 1], 3)
  const mRim = R.mesh(rim)
  const frameP: number[] = []
  {
    const o = 1, i = 0.9
    const q = (a: number[], b: number[], c: number[], d: number[]) => frameP.push(...a, ...b, ...c, ...a, ...c, ...d)
    q([-o, 0, -o], [o, 0, -o], [o, 0, -i], [-o, 0, -i])
    q([-o, 0, i], [o, 0, i], [o, 0, o], [-o, 0, o])
    q([-o, 0, -i], [-i, 0, -i], [-i, 0, i], [-o, 0, i])
    q([i, 0, -i], [o, 0, -i], [o, 0, i], [i, 0, i])
  }
  const mFrame = R.lines(frameP)
  const mDome = R.mesh(makeDome([[0, [0.1, 0.1, 0.24]], [0.42, [0.5, 0.55, 0.8]], [0.52, [1, 0.95, 1]], [0.66, [0.6, 0.62, 0.9]], [1, [0.12, 0.12, 0.3]]], 70))
  sh.light = [0.5, 0.82, 0.32]
  sh.fog = 62

  let floors: Floor[] = []
  let debris: Debris[] = []
  let sparks: Spark[] = []
  let pulses: Pulse[] = []
  let phase = -1
  let combo = 0, bestCombo = 0, perfects = 0, bonus = 0
  let camY = 0, camCX = 0, camCZ = 0, zoom = 1, hueDisp = hueOf(0)
  let toast = '', toastT = 0, toastCol: Vec3 = [1, 0.85, 0.4]
  let missT = 0
  let lastPlace = 0
  const model = newMat(), mvp = newMat()
  const sparkBuf = new Float32Array(160 * 7)

  const score = () => Math.min(MAX_SCORE, floors.length - 1 + bonus)
  const speedNow = () => cfg.v0 + Math.min(2.4, (floors.length - 1) * 0.045)
  const axisX = () => floors.length % 2 === 0 // les étages pairs bougent selon X
  const curPos = () => {
    const top = floors[floors.length - 1]
    return (axisX() ? top.cx : top.cz) + cfg.amp * tri(phase)
  }
  const topY = (n: number) => n * H

  const spawnBlock = () => {
    phase = floors.length % 3 === 1 ? 1 : -1
  }

  const reset = () => {
    floors = [{ cx: 0, cz: 0, w: cfg.w0, d: cfg.w0, hue: hueOf(0), glow: 0 }]
    debris = []; sparks = []; pulses = []
    combo = 0; bestCombo = 0; perfects = 0; bonus = 0
    toast = ''; toastT = 0; missT = 0; lastPlace = 0
    camY = topY(1) - 3.4; camCX = 0; camCZ = 0; zoom = 1; hueDisp = hueOf(0)
    spawnBlock()
  }

  const burst = (cx: number, y: number, cz: number, w: number, d: number, n: number) => {
    for (let i = 0; i < n && sparks.length < 150; i++) {
      const edge = sh.rand() * 4 | 0
      const t = sh.rand() - 0.5
      let x = cx, z = cz
      if (edge === 0) { x += t * w; z -= d / 2 } else if (edge === 1) { x += t * w; z += d / 2 } else if (edge === 2) { z += t * d; x -= w / 2 } else { z += t * d; x += w / 2 }
      const a = sh.rand() * Math.PI * 2
      sparks.push({ x, y, z, vx: Math.cos(a) * 0.8, vy: 1.4 + sh.rand() * 2.6, vz: Math.sin(a) * 0.8, life: 0, max: 0.5 + sh.rand() * 0.5 })
    }
  }

  const addDebris = (cx: number, cz: number, w: number, d: number, y: number, hue: number, dirx: number, dirz: number) => {
    debris.push({ x: cx, y, z: cz, w, d, vx: dirx * 1.2, vy: 0.5, vz: dirz * 1.2, rx: 0, rz: 0, vrx: (sh.rand() - 0.5) * 2 + dirz * 1.2, vrz: (sh.rand() - 0.5) * 2 - dirx * 1.2, hue })
  }

  const place = () => {
    if (sh.state !== 'play') return
    const now = sh.time
    if (now - lastPlace < 0.06) return
    lastPlace = now
    const n = floors.length
    const top = floors[n - 1]
    const ax = axisX()
    const prevC = ax ? top.cx : top.cz
    const size = ax ? top.w : top.d
    const cur = curPos()
    const delta = cur - prevC
    const y = topY(n) - H / 2
    const hue = hueOf(n)
    const overlap = size - Math.abs(delta)
    if (overlap < 0.05) {
      // raté : le bloc entier tombe
      const cx = ax ? cur : top.cx, cz = ax ? top.cz : cur
      addDebris(cx, cz, top.w, top.d, y, hue, ax ? Math.sign(delta) : 0, ax ? 0 : Math.sign(delta))
      combo = 0
      missT = 0
      sh.end(score(), `${n - 1} étage${n - 1 > 1 ? 's' : ''} · ${perfects} parfait${perfects > 1 ? 's' : ''}`, 1.9)
      floors.push({ cx: ax ? cur : top.cx, cz: ax ? top.cz : cur, w: top.w, d: top.d, hue, glow: 0 })
      floors.pop()
      return
    }
    let nf: Floor
    if (Math.abs(delta) <= cfg.tol) {
      combo++
      perfects++
      bestCombo = Math.max(bestCombo, combo)
      bonus += Math.min(combo, 3)
      let w = top.w, d = top.d
      if (combo >= 3) { // le bloc regagne un peu de largeur
        if (ax) w = Math.min(cfg.w0, w + 0.22); else d = Math.min(cfg.w0, d + 0.22)
      }
      nf = { cx: top.cx, cz: top.cz, w, d, hue, glow: 1 }
      pulses.push({ cx: nf.cx, cy: topY(n), cz: nf.cz, w: nf.w, d: nf.d, t: 0 })
      burst(nf.cx, topY(n), nf.cz, nf.w, nf.d, 26)
      toast = combo >= 2 ? `PARFAIT !  ×${combo}` : 'PARFAIT !'
      toastCol = [1, 0.85, 0.35]
      toastT = 1
    } else {
      combo = 0
      // partie conservée
      const lo = Math.max(prevC - size / 2, cur - size / 2), hi = Math.min(prevC + size / 2, cur + size / 2)
      const c = (lo + hi) / 2
      // morceau coupé
      const cutC = delta > 0 ? (prevC + size / 2 + cur + size / 2) / 2 : (prevC - size / 2 + cur - size / 2) / 2
      const cutS = Math.abs(delta)
      if (ax) {
        nf = { cx: c, cz: top.cz, w: overlap, d: top.d, hue, glow: 0.4 }
        addDebris(cutC, top.cz, cutS, top.d, y, hue, Math.sign(delta), 0)
      } else {
        nf = { cx: top.cx, cz: c, w: top.w, d: overlap, hue, glow: 0.4 }
        addDebris(top.cx, cutC, top.w, cutS, y, hue, 0, Math.sign(delta))
      }
      toastT = 0
    }
    floors.push(nf)
    sh.score(score())
    if (score() >= MAX_SCORE) {
      toast = 'SOMMET ATTEINT !'
      toastCol = [0.5, 1, 0.8]
      toastT = 2
      sh.end(score(), `${floors.length - 1} étages · ${perfects} parfaits · sommet atteint`, 1.4)
      return
    }
    spawnBlock()
  }

  const updateFx = (dt: number) => {
    for (let i = debris.length - 1; i >= 0; i--) {
      const b = debris[i]
      b.vy -= 14 * dt
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt
      b.rx += b.vrx * dt; b.rz += b.vrz * dt
      if (b.y < camY - 22) debris.splice(i, 1)
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]
      s.life += dt
      if (s.life > s.max) { sparks.splice(i, 1); continue }
      s.vy -= 3 * dt
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt
    }
    for (let i = pulses.length - 1; i >= 0; i--) {
      pulses[i].t += dt
      if (pulses[i].t > 0.7) pulses.splice(i, 1)
    }
    for (const f of floors) if (f.glow > 0) f.glow = Math.max(0, f.glow - dt * 2.2)
    if (toastT > 0) toastT -= dt
  }

  const update = (dt: number) => {
    phase += (dt * speedNow()) / cfg.amp
    updateFx(dt)
  }
  const idle = (dt: number, dying: boolean) => {
    if (!dying) phase += (dt * (cfg.v0 * 0.8)) / cfg.amp
    else missT += dt
    updateFx(dt)
  }

  const draw = (t: number) => {
    const n = floors.length
    const dying = sh.state === 'dying' || sh.state === 'over'
    const top = floors[n - 1]
    // caméra
    const aspect = Math.max(0.3, sh.aspect)
    const zk = clamp(1.3 / aspect, 1, 2.6)
    const zoomT = dying ? 1 + Math.min(2.0, (n * H) / 9) : 1
    zoom = damp(zoom, zoomT, 1.6, 0.016)
    const ty = dying ? topY(n) * 0.5 - 1 : topY(n) - 3.3
    camY = damp(camY, ty, dying ? 1.5 : 3.2, 0.016)
    camCX = damp(camCX, top.cx * 0.6, 2, 0.016)
    camCZ = damp(camCZ, top.cz * 0.6, 2, 0.016)
    const dist = 15.5 * zk * zoom
    const sway = sh.ctx.reduced ? 0 : Math.sin(t * 0.25) * 0.05
    const az = Math.PI / 4 + sway
    const eye: Vec3 = [camCX + Math.cos(az) * dist * 0.84, camY + dist * 0.5, camCZ + Math.sin(az) * dist * 0.84]
    sh.camera(eye, [camCX, camY, camCZ], [0, 1, 0], (38 * Math.PI) / 180, 0.3, 200)
    // ciel teinté par l'altitude
    hueDisp = damp(hueDisp, hueOf(n), 2, 0.016)
    const skyTint = hsl(hueDisp + 0.04, 0.7, 0.62)
    sh.fogc = mix3([0, 0, 0], mix3(skyTint, [0.5, 0.5, 0.7], 0.15), 0.55)
    R.clear(sh.fogc[0], sh.fogc[1], sh.fogc[2], 1)
    sh.sky(mDome, skyTint)

    // tour
    const from = Math.max(1, n - 42)
    // base (colonne)
    const b0 = floors[0]
    compose(model, b0.cx, -30 + 0.0, b0.cz, 0, 0, 0, b0.w, 60, b0.d)
    sh.draw(mBox, model, blockCol(b0.hue), undefined, undefined)
    compose(model, b0.cx, -0.035, b0.cz, 0, 0, 0, b0.w, 0.07, b0.d)
    sh.draw(mRim, model, mix3(blockCol(b0.hue), [1, 1, 1], 0.35))
    for (let i = from; i < n; i++) {
      const f = floors[i]
      const col = blockCol(f.hue)
      const g = f.glow * 0.28
      compose(model, f.cx, topY(i) - H / 2, f.cz, 0, 0, 0, f.w, H, f.d)
      sh.draw(mBox, model, col, g > 0 ? [g, g, g] : undefined)
      compose(model, f.cx, topY(i) - H * 0.04, f.cz, 0, 0, 0, f.w, H * 0.08, f.d)
      sh.draw(mRim, model, mix3(col, [1, 1, 1], 0.4), g > 0 ? [g, g, g] : undefined)
    }
    // bloc mobile
    if (sh.state !== 'dying' && sh.state !== 'over') {
      const ax = axisX()
      const cur = curPos()
      const cx = ax ? cur : top.cx, cz = ax ? top.cz : cur
      const hue = hueOf(n)
      const col = blockCol(hue)
      const y = topY(n) - H / 2
      compose(model, cx, y, cz, 0, 0, 0, top.w, H, top.d)
      sh.draw(mBox, model, col)
      compose(model, cx, topY(n) - H * 0.04, cz, 0, 0, 0, top.w, H * 0.08, top.d)
      sh.draw(mRim, model, mix3(col, [1, 1, 1], 0.4))
    }
    // débris
    for (const b of debris) {
      const col = blockCol(b.hue)
      compose(model, b.x, b.y, b.z, b.rx, 0, b.rz, b.w, H, b.d)
      sh.draw(mBox, model, col)
    }
    // ondes « parfait »
    for (const p of pulses) {
      const k = p.t / 0.7
      const s = 1 + k * 0.45
      compose(model, p.cx, p.cy + 0.01, p.cz, 0, 0, 0, (p.w / 2) * s, 1, (p.d / 2) * s)
      mulTo(mvp, sh.vp, model)
      R.drawFlat(mFrame, mvp, [1, 0.92, 0.55, (1 - k) * 0.9], 'tris', 120)
    }
    // étincelles
    let m = 0
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i], k = 1 - s.life / s.max, o = m * 7
      sparkBuf[o] = s.x; sparkBuf[o + 1] = s.y; sparkBuf[o + 2] = s.z
      sparkBuf[o + 3] = 1 * k; sparkBuf[o + 4] = 0.9 * k; sparkBuf[o + 5] = 0.55 * k; sparkBuf[o + 6] = 1.2
      m++
    }
    R.drawPoints(sparkBuf, m, sh.vp, 22 * (R.gl.drawingBufferHeight / 800) * 4)
  }

  const hud = (g: CanvasRenderingContext2D, W: number, H2: number) => {
    const u = sh.u
    const pad = Math.max(10, u * 0.6)
    const s = score()
    chip(g, pad, pad, u * 8.4, u * 2.7)
    txt(g, 'Score', pad + u * 0.7, pad + u * 0.85, u * 0.8, '#b9bce6', 'left', 600)
    txt(g, String(s), pad + u * 0.7, pad + u * 1.85, u * 1.5, '#ffffff', 'left', 800)
    const w2 = u * 8.2
    chip(g, W - pad - w2, pad, w2, u * 2.7)
    txt(g, `Étage ${floors.length - 1}`, W - pad - u * 0.7, pad + u * 0.85, u * 1.0, '#9fe8ff', 'right')
    txt(g, combo >= 2 ? `Combo ×${combo}` : `Parfaits ${perfects}`, W - pad - u * 0.7, pad + u * 1.85, u * 1.0, combo >= 2 ? '#ffd76a' : '#c9ceea', 'right')
    if (toastT > 0) {
      const k = clamp(toastT, 0, 1)
      txt(g, toast, W / 2, H2 * 0.3 - (1 - k) * 28, u * (combo >= 3 ? 2.0 : 1.7), `rgb(${Math.round(toastCol[0] * 255)},${Math.round(toastCol[1] * 255)},${Math.round(toastCol[2] * 255)})`, 'center', 800, clamp(k * 2.5, 0, 1))
    }
    if (sh.state === 'play' && floors.length < 5) txt(g, sh.coarse ? 'Touche l’écran pour poser le bloc' : 'Clic / Espace : poser le bloc', W / 2, H2 - pad - u * 1.2, u * 1.0, '#ffffff', 'center', 600, 0.85)
    if (missT > 0.2 && (sh.state === 'dying' || sh.state === 'over')) txt(g, 'Raté !', W / 2, H2 * 0.3, u * 2.0, '#ff7a8a', 'center', 800, clamp((missT - 0.2) * 3, 0, 1))
  }

  return {
    reset, update, idle, draw, hud,
    key: (code, down) => { if (down) place() },
    pointer: (kind) => { if (kind === 'down') place() },
    help: 'Clic, Espace ou toucher : pose le bloc quand il est aligné. Ce qui dépasse est coupé ; un pose parfait enchaîne un combo.',
  }
}

export const TOUR3D: SoloGame = {
  id: 'tour3d',
  name: 'Tour 3D',
  icon: '🏗️',
  desc: 'Empile des blocs oscillants le plus haut possible. Le dépassement est coupé : sois précis pour enchaîner les poses parfaites.',
  controls: 'Clic / Espace / toucher : poser le bloc',
  kind: '3d',
  unit: 'pts',
  maxScore: MAX_SCORE,
  start: (ctx) => runShell(ctx, 'Tour 3D', make),
}

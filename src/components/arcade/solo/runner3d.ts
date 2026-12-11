// Course 3D : coureur sur 3 voies dans un couloir néon.
import { chip, clamp, compose, css, damp, hsl, makeDome, makeStars, mulberry32, mulTo, newMat, ringTris, runShell, txt, type Impl, type Mat4, type MakeImpl, type Shell, type Vec3, MeshBuilder, m4 } from './shell3d'
import type { SoloGame } from './types'

const SEG = 24
const LANE = 2
const BG: Vec3 = [0.05, 0.03, 0.13]
const CYAN: Vec3 = [0.2, 0.95, 1]
const MAG: Vec3 = [1, 0.22, 0.75]
const VIOLET: Vec3 = [0.55, 0.38, 1]
const GOLD: Vec3 = [1, 0.8, 0.28]
const ORANGE: Vec3 = [1, 0.55, 0.15]
const PAL: Vec3[] = [CYAN, MAG, VIOLET, GOLD]
const dim = (c: Vec3, k: number): Vec3 => [c[0] * k, c[1] * k, c[2] * k]

function segMesh(rng: () => number, v: number): MeshBuilder {
  const b = new MeshBuilder()
  const FLOOR: Vec3 = [0.075, 0.065, 0.17]
  const cA = PAL[v % 4], cB = PAL[(v + 1) % 4]
  for (let l = -1; l <= 1; l++) b.box(l * LANE, -0.1, -SEG / 2, 0.93, 0.1, SEG / 2, FLOOR, 2)
  b.box(0, -0.62, -SEG / 2, 45, 0.5, SEG / 2, [0.04, 0.035, 0.1], 2)
  for (const x of [-3, -1, 1, 3]) b.box(x, 0.012, -SEG / 2, 0.045, 0.012, SEG / 2, x === 3 || x === -3 ? cA : dim(CYAN, 0.8), 3)
  for (let z = 1.5; z < SEG; z += 3) b.box(0, 0.011, -z, 3, 0.01, 0.025, dim(MAG, 0.5), 3)
  for (const s of [-1, 1]) {
    b.box(s * 3.95, 1.5, -SEG / 2, 0.35, 1.5, SEG / 2, [0.11, 0.1, 0.24], 2)
    b.box(s * 3.58, 0.22, -SEG / 2, 0.03, 0.07, SEG / 2, cA, 3)
    b.box(s * 3.58, 2.6, -SEG / 2, 0.03, 0.06, SEG / 2, cB, 3)
    for (let z = 0; z < SEG; z += 4) b.box(s * 3.58, 1.4, -z, 0.025, 1.15, 0.04, dim(VIOLET, 0.55), 3)
    for (let n = 0; n < 4; n++) {
      const z = -rng() * SEG, x = s * (6.5 + rng() * 11), h = 5 + rng() * 20, w = 1 + rng() * 2.2, d = 1 + rng() * 2
      b.box(x, h / 2, z, w, h / 2, d, [0.05 + rng() * 0.05, 0.045, 0.13 + rng() * 0.06], 2)
      const col = PAL[Math.floor(rng() * 4)]
      const fx = x - s * (w + 0.02)
      const rows = 2 + Math.floor(rng() * 3)
      for (let r = 0; r < rows; r++) b.box(fx, 1.5 + (h - 2.5) * (r / rows) + rng() * 1.2, z, 0.025, 0.06, d * 0.9, col, 3)
      b.box(x, h + 0.05, z, w * 0.6, 0.05, d * 0.6, col, 3)
    }
  }
  for (const z of [0, SEG / 2]) {
    b.box(0, 4.35, -z, 3.95, 0.07, 0.07, z === 0 ? cA : cB, 3)
    b.box(0, 4.05, -z, 3.95, 0.03, 0.03, dim(z === 0 ? cB : cA, 0.6), 3)
  }
  return b
}

function barrierMesh(): MeshBuilder {
  const b = new MeshBuilder()
  b.box(0, 0.36, 0, 0.88, 0.36, 0.3, [0.55, 0.08, 0.2], 2)
  b.box(0, 0.76, 0, 0.9, 0.04, 0.32, ORANGE, 3)
  for (let i = -3; i <= 3; i++) b.box(i * 0.24, 0.36, 0.305, 0.07, 0.3, 0.01, [1, 0.85, 0.3], 3)
  b.box(0, 0.04, 0, 0.9, 0.04, 0.32, MAG, 3)
  return b
}
function beamMesh(): MeshBuilder {
  const b = new MeshBuilder()
  b.box(0, 1.65, 0, 0.98, 0.55, 0.32, [0.28, 0.08, 0.35], 2)
  b.box(0, 1.1, 0, 0.98, 0.04, 0.34, ORANGE, 3)
  b.box(0, 2.22, 0, 0.98, 0.03, 0.34, MAG, 3)
  for (let i = -3; i <= 3; i++) b.box(i * 0.26, 1.65, 0.325, 0.06, 0.4, 0.01, [1, 0.85, 0.3], 3)
  for (const s of [-1, 1]) b.box(s * 0.97, 1.1, 0, 0.06, 1.1, 0.07, [0.2, 0.18, 0.4], 2)
  return b
}
function blockMesh(): MeshBuilder {
  const b = new MeshBuilder()
  const hx = 0.86, hy = 1.1, hz = 0.8
  b.box(0, hy, 0, hx, hy, hz, [0.16, 0.12, 0.38], 2)
  const t = 0.045
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * hx, hy, sz * hz, t, hy + t, t, CYAN, 3)
  for (const sy of [0, 2 * hy]) for (const sz of [-1, 1]) b.box(0, sy, sz * hz, hx + t, t, t, MAG, 3)
  for (const sy of [0, 2 * hy]) for (const sx of [-1, 1]) b.box(sx * hx, sy, 0, t, t, hz + t, MAG, 3)
  b.box(0, hy, hz + 0.01, 0.4, 0.4, 0.01, VIOLET, 3)
  b.box(0, hy, hz + 0.02, 0.18, 0.18, 0.01, CYAN, 3)
  return b
}
function runnerMeshes() {
  const SUIT: Vec3 = [0.22, 0.3, 0.95]
  const body = new MeshBuilder()
  body.box(0, 0.32, 0, 0.24, 0.32, 0.14, SUIT, 2)
  body.box(0, 0.42, 0.145, 0.2, 0.04, 0.01, CYAN, 3)
  body.box(0, 0.3, 0.145, 0.2, 0.04, 0.01, MAG, 3)
  body.box(0, 0.02, 0, 0.25, 0.04, 0.15, [0.9, 0.9, 1], 2)
  body.sphere(0, 0.88, 0, 0.21, [0.92, 0.92, 1], 1, 12, 8)
  body.box(0, 0.9, 0.16, 0.15, 0.055, 0.08, CYAN, 3)
  const leg = new MeshBuilder()
  leg.box(0, -0.38, 0, 0.09, 0.38, 0.1, [0.12, 0.14, 0.5], 2)
  leg.box(0, -0.74, 0.04, 0.1, 0.05, 0.14, [1, 0.35, 0.7], 3)
  const arm = new MeshBuilder()
  arm.box(0, -0.25, 0, 0.065, 0.25, 0.065, SUIT, 2)
  arm.box(0, -0.52, 0, 0.07, 0.05, 0.07, CYAN, 3)
  return { body, leg, arm }
}

type Ent = { k: number; lane: number; z: number; y: number; on: boolean }
type Part = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; r: number; g: number; b: number }

const CFG = {
  facile: { v0: 12, cap: 11, k: 0.009, sp: 1.12, mix: 0.18 },
  normal: { v0: 15, cap: 13, k: 0.011, sp: 1, mix: 0.3 },
  difficile: { v0: 18, cap: 15, k: 0.013, sp: 0.88, mix: 0.45 },
} as const

const make: MakeImpl = (sh: Shell): Impl => {
  const R = sh.R
  const cfg = CFG[sh.ctx.difficulty] ?? CFG.normal
  const segs: ReturnType<typeof R.mesh>[] = []
  for (let v = 0; v < 4; v++) segs.push(R.mesh(segMesh(mulberry32(sh.ctx.seed * 31 + v * 977 + 5), v)))
  const mBarrier = R.mesh(barrierMesh()), mBeam = R.mesh(beamMesh()), mBlock = R.mesh(blockMesh())
  const rm = runnerMeshes()
  const mBody = R.mesh(rm.body), mLeg = R.mesh(rm.leg), mArm = R.mesh(rm.arm)
  const cg = new MeshBuilder()
  cg.gem(0, 0, 0, 0.3, 0.42, GOLD, 0)
  const mCoin = R.mesh(cg)
  const sky = R.mesh(makeDome([[0, [0.02, 0.01, 0.09]], [0.38, [0.12, 0.04, 0.3]], [0.5, [0.7, 0.12, 0.5]], [0.54, [0.2, 0.05, 0.3]], [1, [0.03, 0.02, 0.08]]]))
  const stars = makeStars(mulberry32(sh.ctx.seed + 7), 260, 90)
  const glowRing = R.lines(ringTris(0, 1, 20))
  sh.fogc = BG
  sh.fog = 105
  sh.light = [0.35, 0.8, 0.55]

  // motifs fixes (poussière néon)
  const mr = mulberry32(sh.ctx.seed ^ 0x51ed)
  const MN = 110
  const motes = new Float32Array(MN * 4)
  for (let i = 0; i < MN; i++) {
    motes[i * 4] = (mr() - 0.5) * 8; motes[i * 4 + 1] = mr() * 4.5; motes[i * 4 + 2] = mr() * 100; motes[i * 4 + 3] = mr()
  }
  const ptBuf = new Float32Array((MN + 260) * 7)

  // ----- état -----
  let rng = mulberry32(sh.ctx.seed)
  let ents: Ent[] = []
  let parts: Part[] = []
  let pz = 0, px = 0, lane = 0, py = 0, vy = 0
  let slide = 0, wantSlide = false, jumpBuf = 0
  let dist = 0, coins = 0, speed = 0
  let rowZ = -42
  let shake = 0, flash = 0, hitT = 0, phase = 0, camX = 0
  let dead = false
  let toast = ''
  let toastT = 0
  const model = newMat(), local = newMat(), grp = newMat(), mvp = newMat()

  const speedAt = (d: number) => cfg.v0 + Math.min(cfg.cap, d * cfg.k)

  const addRow = () => {
    const v = speedAt(-rowZ)
    const z = rowZ
    const r = rng()
    const dens = cfg.mix + Math.min(0.3, -rowZ / 5000)
    const free = Math.floor(rng() * 3) - 1
    const span = (n: number) => { // n voies parmi 3, au hasard
      const arr = [-1, 0, 1]
      for (let i = 2; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t }
      return arr.slice(0, n)
    }
    const coinLine = (ln: number, n: number, y = 0.95, zz = z) => { for (let i = 0; i < n; i++) ents.push({ k: 3, lane: ln, z: zz - i * 1.6, y, on: true }) }
    const coinArc = (ln: number) => { for (let i = 0; i < 5; i++) ents.push({ k: 3, lane: ln, z: z + 3.2 - i * 1.6, y: 0.9 + Math.sin((i / 4) * Math.PI) * 1.35, on: true }) }
    if (r < 0.2) {
      coinLine(Math.floor(rng() * 3) - 1, 6)
    } else if (r < 0.42) { // barrières basses
      const n = rng() < dens ? 3 : rng() < 0.5 ? 2 : 1
      for (const l of span(n)) ents.push({ k: 0, lane: l, z, y: 0, on: true })
      coinArc(rng() < 0.6 ? free : 0)
    } else if (r < 0.62) { // poutres hautes
      const n = rng() < dens ? 3 : rng() < 0.5 ? 2 : 1
      for (const l of span(n)) ents.push({ k: 1, lane: l, z, y: 0, on: true })
      coinLine(free, 4, 0.55, z + 2)
    } else if (r < 0.82) { // blocs
      const n = rng() < dens * 0.8 ? 2 : 1
      const blocked = span(n)
      for (const l of blocked) ents.push({ k: 2, lane: l, z, y: 0, on: true })
      const open = [-1, 0, 1].find((l) => !blocked.includes(l)) ?? 0
      coinLine(open, 5)
    } else { // mélange : bloc + barrière + voie libre
      const s = span(3)
      ents.push({ k: 2, lane: s[0], z, y: 0, on: true })
      ents.push({ k: rng() < 0.5 ? 0 : 1, lane: s[1], z, y: 0, on: true })
      coinLine(s[2], 6)
    }
    rowZ -= clamp(v * 0.95 * cfg.sp + 6, 14, 42)
  }

  const burst = (x: number, y: number, z: number, n: number, col: Vec3, sp: number) => {
    for (let i = 0; i < n && parts.length < 240; i++) {
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.3) * 1.2
      const s = sp * (0.4 + Math.random() * 0.8)
      parts.push({ x, y, z, vx: Math.cos(a) * s, vy: Math.sin(e) * s + 1.5, vz: Math.sin(a) * s * 0.6 + 2, life: 0, max: 0.4 + Math.random() * 0.5, r: col[0], g: col[1], b: col[2] })
    }
  }

  const reset = () => {
    rng = mulberry32(sh.ctx.seed)
    ents = []
    parts = []
    pz = 0; px = 0; lane = 0; py = 0; vy = 0; slide = 0; wantSlide = false; jumpBuf = 0
    dist = 0; coins = 0; speed = cfg.v0; rowZ = -42; shake = 0; flash = 0; hitT = 0; dead = false; camX = 0
    toast = ''; toastT = 0
    while (rowZ > pz - 115) addRow()
  }

  const moveLane = (d: number) => { lane = clamp(lane + d, -1, 1) }
  const jump = () => {
    if (dead) return
    if (py <= 0.02) { vy = 9.3; slide = 0; jumpBuf = 0; burst(px, 0.05, pz, 6, [0.5, 0.8, 1], 2.5) } else jumpBuf = 0.14
  }
  const doSlide = () => {
    if (dead) return
    if (py > 0.05) { vy = Math.min(vy, -15); wantSlide = true } else { slide = 0.7; wantSlide = false }
  }

  // swipe
  const ptr = new Map<number, { x: number; y: number; done: boolean }>()
  const score = () => Math.floor(dist) + coins * 10

  const update = (dt: number) => {
    speed = damp(speed, speedAt(dist), 3, dt)
    const sp = speed
    pz -= sp * dt
    dist = -pz
    phase += sp * dt * 1.15
    // voies
    const tx = lane * LANE
    const dx = tx - px
    const stp = 20 * dt
    px += Math.abs(dx) < stp ? dx : Math.sign(dx) * stp
    // saut / glisse
    if (py > 0 || vy > 0) {
      vy -= 27 * dt
      py += vy * dt
      if (py <= 0) {
        py = 0; vy = 0
        if (jumpBuf > 0) { jump() } else if (wantSlide) { slide = 0.7; wantSlide = false }
        burst(px, 0.05, pz, 5, [0.6, 0.7, 1], 2)
      }
    }
    if (jumpBuf > 0) jumpBuf -= dt
    if (slide > 0) slide -= dt
    // génération
    while (rowZ > pz - 115) addRow()
    // collisions
    const h = slide > 0 ? 0.72 : 1.72
    for (let i = ents.length - 1; i >= 0; i--) {
      const e = ents[i]
      if (e.z > pz + 8) { ents.splice(i, 1); continue }
      if (!e.on) continue
      const dz = e.z - pz
      if (dz > 1.1 || dz < -1.1) continue
      const ex = e.lane * LANE
      if (e.k === 3) {
        if (Math.abs(ex - px) < 0.85 && Math.abs(dz) < 1.0 && Math.abs(e.y - (py + h * 0.5 + 0.1)) < 1.15) {
          e.on = false; coins++
          burst(ex, e.y, e.z, 10, GOLD, 4)
          toast = '+10'; toastT = 0.5
          sh.score(score())
        }
        continue
      }
      if (Math.abs(ex - px) > 1.12 || Math.abs(dz) > 0.75) continue
      let hit = false
      if (e.k === 0) hit = py < 0.68
      else if (e.k === 1) hit = py + h > 1.04
      else hit = py < 2.2
      if (hit) {
        dead = true
        shake = sh.ctx.reduced ? 0 : 0.5
        flash = sh.ctx.reduced ? 0 : 1
        burst(px, 1, pz, 40, [1, 0.4, 0.5], 7)
        sh.end(score(), `${Math.floor(dist)} m · ${coins} pièce${coins > 1 ? 's' : ''}`, 1.1)
        return
      }
    }
    sh.score(score())
    if (toastT > 0) toastT -= dt
  }

  const idle = (dt: number, dying: boolean) => {
    if (dying) {
      hitT += dt
      speed = damp(speed, 0, 3.2, dt)
      pz -= speed * dt
      if (shake > 0) shake = Math.max(0, shake - dt * 1.2)
      flash = Math.max(0, flash - dt * 1.6)
    } else {
      phase += dt * 4
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]
      p.life += dt
      if (p.life > p.max) { parts.splice(i, 1); continue }
      p.vy -= 12 * dt
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
    }
  }

  const drawEnt = (e: Ent, t: number) => {
    const x = e.lane * LANE
    if (e.k === 3) {
      if (!e.on) return
      compose(model, x, e.y + Math.sin(t * 3 + e.z) * 0.06, e.z, 0, t * 3 + e.z, 0, 1)
      sh.draw(mCoin, model)
    } else {
      compose(model, x, 0, e.z, 0, 0, 0, 1)
      sh.draw(e.k === 0 ? mBarrier : e.k === 1 ? mBeam : mBlock, model)
    }
  }

  const draw = (t: number) => {
    // caméra
    camX = damp(camX, px, 6, 0.016)
    const sk = shake > 0 ? shake : 0
    const sx = sk ? (Math.random() - 0.5) * sk * 0.5 : 0, sy = sk ? (Math.random() - 0.5) * sk * 0.4 : 0
    const sf = clamp((speed - 11) / 26, 0, 1)
    const eye: Vec3 = [camX * 0.55 + sx, 3.05 + sy, pz + 5.6]
    const at: Vec3 = [camX * 0.35, 1.05, pz - 10]
    sh.camera(eye, at, [0, 1, 0], (60 + sf * 16) * Math.PI / 180, 0.1, 230)
    sh.R.clear(BG[0], BG[1], BG[2], 1)
    sh.sky(sky)
    sh.stars(stars, 260, 2.2)
    // décor
    const k0 = Math.floor(-pz / SEG)
    for (let k = k0 - 1; k <= k0 + 5; k++) {
      const v = ((k * 2654435761) >>> 0) % 4
      compose(model, 0, 0, -k * SEG, 0, 0, 0, 1)
      sh.draw(segs[v], model)
    }
    // entités
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i]
      if (e.z < pz - 110) continue
      drawEnt(e, t)
    }
    // coureur
    drawRunner(t)
    // halo sous le coureur
    if (!dead) {
      compose(model, px, 0.03, pz, 0, 0, 0, 0.75, 1, 0.75)
      mulTo(mvp, sh.vp, model)
      sh.R.drawFlat(glowRing, mvp, [0.1, 0.5, 0.6, 0.55], 'tris', 100)
    }
    // particules + motifs
    let n = 0
    for (let i = 0; i < MN; i++) {
      const zr = ((motes[i * 4 + 2] - pz) % 100 + 100) % 100 - 92
      const o = n * 7
      ptBuf[o] = motes[i * 4] + camX * 0.2; ptBuf[o + 1] = motes[i * 4 + 1]; ptBuf[o + 2] = pz + zr
      const c = hsl(0.55 + motes[i * 4 + 3] * 0.4, 0.8, 0.6)
      const a = 0.35 + motes[i * 4 + 3] * 0.4
      ptBuf[o + 3] = c[0] * a; ptBuf[o + 4] = c[1] * a; ptBuf[o + 5] = c[2] * a; ptBuf[o + 6] = 1
      n++
    }
    for (let i = 0; i < parts.length && n < MN + 250; i++) {
      const p = parts[i], o = n * 7, k = 1 - p.life / p.max
      ptBuf[o] = p.x; ptBuf[o + 1] = p.y; ptBuf[o + 2] = p.z
      ptBuf[o + 3] = p.r * k; ptBuf[o + 4] = p.g * k; ptBuf[o + 5] = p.b * k; ptBuf[o + 6] = 1.8 * k + 0.3
      n++
    }
    sh.R.drawPoints(ptBuf, n, sh.vp, 5.5 * sh.dpr * (sh.R.gl.drawingBufferHeight / 800) * 3)
  }

  const drawRunner = (t: number) => {
    const sliding = slide > 0 && py <= 0.05
    const airborne = py > 0.05
    const ph = phase
    const bob = airborne || sliding || dead ? 0 : Math.abs(Math.sin(ph)) * 0.07
    let pitch = 0
    if (sliding) pitch = 1.15
    if (dead) pitch = 0.6 + hitT * 2.2
    const hipY = 0.8 + py + (sliding ? -0.25 : 0) + bob + (dead ? Math.max(0, 0.6 - hitT) * 0.0 : 0)
    const roll = (px - lane * LANE) * -0.12
    compose(grp, px, hipY, pz, pitch, dead ? hitT * 3 : 0, roll, 1)
    sh.draw(mBody, grp)
    let la = Math.sin(ph) * 0.95, ra = -la, aa = -la * 0.8, ab = la * 0.8
    if (airborne) { la = 0.7; ra = -0.35; aa = -1.2; ab = 0.6 }
    if (sliding) { la = 0.1; ra = 0.1; aa = -0.2; ab = -0.3 }
    if (dead) { la = -0.4; ra = 0.5; aa = 1; ab = -1 }
    compose(local, -0.12, 0, 0, la, 0, 0, 1); mulTo(model, grp, local); sh.draw(mLeg, model)
    compose(local, 0.12, 0, 0, ra, 0, 0, 1); mulTo(model, grp, local); sh.draw(mLeg, model)
    compose(local, -0.33, 0.6, 0, aa, 0, 0, 1); mulTo(model, grp, local); sh.draw(mArm, model)
    compose(local, 0.33, 0.6, 0, ab, 0, 0, 1); mulTo(model, grp, local); sh.draw(mArm, model)
    void t
  }

  const hud = (g: CanvasRenderingContext2D, W: number, H: number) => {
    const u = sh.u
    const pad = Math.max(10, u * 0.6)
    const s = score()
    chip(g, pad, pad, u * 9.2, u * 2.6)
    txt(g, 'Score', pad + u * 0.7, pad + u * 0.85, u * 0.8, '#b9bce6', 'left', 600)
    txt(g, String(s), pad + u * 0.7, pad + u * 1.85, u * 1.5, '#ffffff', 'left', 800)
    const w2 = u * 8.2
    chip(g, W - pad - w2, pad, w2, u * 2.6)
    txt(g, `${Math.floor(dist)} m`, W - pad - u * 0.7, pad + u * 0.85, u * 1.0, '#7ff3ff', 'right')
    txt(g, `${coins} pièce${coins > 1 ? 's' : ''}`, W - pad - u * 0.7, pad + u * 1.85, u * 1.0, '#ffd76a', 'right')
    // jauge de vitesse
    const k = clamp((speed - cfg.v0) / cfg.cap, 0, 1)
    const bw = Math.min(W * 0.5, 260), bx = (W - bw) / 2, by = H - pad - 12
    g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(bx, by, bw, 6)
    g.fillStyle = css(hsl(0.5 - k * 0.45, 0.9, 0.6)); g.fillRect(bx, by, bw * (0.06 + k * 0.94), 6)
    if (toastT > 0) txt(g, toast, W / 2, H * 0.3 - (0.5 - toastT) * 40, u * 1.4, '#ffd76a', 'center', 800, clamp(toastT * 3, 0, 1))
    if (flash > 0 && !sh.ctx.reduced) { g.fillStyle = `rgba(255,40,70,${flash * 0.35})`; g.fillRect(0, 0, W, H) }
    if (sh.state === 'play' && dist < 60) txt(g, sh.coarse ? 'Glisse : ← → voies · ↑ saut · ↓ glisse' : '← → voies · ↑ saut · ↓ glisse', W / 2, H - pad - 40, u * 0.95, '#ffffff', 'center', 600, clamp(1 - dist / 60, 0, 0.9))
  }

  const key = (code: string, down: boolean) => {
    if (!down) return
    if (code === 'ArrowLeft' || code === 'KeyA') moveLane(-1)
    else if (code === 'ArrowRight' || code === 'KeyD') moveLane(1)
    else if (code === 'ArrowUp' || code === 'KeyW' || code === 'Space') jump()
    else if (code === 'ArrowDown' || code === 'KeyS') doSlide()
  }
  const pointer: Impl['pointer'] = (kind, p) => {
    if (kind === 'down') { ptr.set(p.id, { x: p.x, y: p.y, done: false }); return }
    const s = ptr.get(p.id)
    if (!s) return
    if (kind === 'up') {
      if (!s.done && Math.hypot(p.x - s.x, p.y - s.y) < 14) jump()
      ptr.delete(p.id)
      return
    }
    if (s.done) return
    const dx = p.x - s.x, dy = p.y - s.y
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return
    s.done = true
    if (Math.abs(dx) > Math.abs(dy)) moveLane(dx > 0 ? 1 : -1)
    else if (dy < 0) jump()
    else doSlide()
  }

  return { reset, update, idle, draw, hud, key, pointer, help: '← → changer de voie · ↑ ou Espace : sauter · ↓ : glisser. Au doigt : glisse dans la direction voulue.' }
}

export const RUNNER3D: SoloGame = {
  id: 'runner3d',
  name: 'Course néon 3D',
  icon: '🏃',
  desc: 'Cours dans un couloir néon, saute les barrières, glisse sous les poutres et ramasse les pièces.',
  controls: '← → voies · ↑ / Espace saut · ↓ glisse (ou glisser le doigt)',
  kind: '3d',
  unit: 'pts',
  maxScore: 15000,
  start: (ctx) => runShell(ctx, 'Course néon 3D', make),
}

void m4
void (null as unknown as Mat4)

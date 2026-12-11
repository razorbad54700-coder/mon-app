// Tunnel : vol subjectif dans un tunnel, passe dans les ouvertures des cloisons sans les toucher.
import { chip, clamp, compose, damp, makeDome, makeStars, mulberry32, newMat, runShell, txt, MeshBuilder, type Impl, type MakeImpl, type Shell, type Vec3 } from './shell3d'
import type { SoloGame } from './types'

const TR = 4.4 // rayon du tunnel
const GAP = 16 // distance entre cloisons
const CFG = {
  facile: { v0: 9, vmax: 22, hole0: 2.3, holeMin: 1.7, steer: 9 },
  normal: { v0: 11, vmax: 28, hole0: 2.0, holeMin: 1.45, steer: 10 },
  difficile: { v0: 13, vmax: 34, hole0: 1.8, holeMin: 1.25, steer: 11 },
} as const
type Wall = { z: number; cx: number; cy: number; hole: number; passed: boolean; hue: number }

function wallMesh(): MeshBuilder {
  const b = new MeshBuilder()
  const n = 32, ri = 1, ro = 7.2
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, c = ((i + 1) / n) * Math.PI * 2
    const A: Vec3 = [Math.cos(a) * ri, Math.sin(a) * ri, 0], B: Vec3 = [Math.cos(c) * ri, Math.sin(c) * ri, 0]
    const C: Vec3 = [Math.cos(c) * ro, Math.sin(c) * ro, 0], D: Vec3 = [Math.cos(a) * ro, Math.sin(a) * ro, 0]
    b.quad(A, D, C, B, [0.55, 0.5, 0.75], 2, [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1])
    b.quad(A, B, C, D, [0.35, 0.3, 0.55], 2, [0, 0, -1], [0, 0, -1], [0, 0, -1], [0, 0, -1])
  }
  return b
}

const make: MakeImpl = (sh: Shell): Impl => {
  const R = sh.R
  const cfg = CFG[sh.ctx.difficulty] ?? CFG.normal
  const mWall = R.mesh(wallMesh())
  const rb = new MeshBuilder(); rb.torus(0, 0, 0, 1, 0.07, [1, 1, 1], 1, 40, 8, 'z')
  const mRing = R.mesh(rb)
  const gb = new MeshBuilder(); gb.torus(0, 0, 0, TR, 0.05, [0.3, 0.6, 1], 2, 36, 6, 'z')
  const mGuide = R.mesh(gb)
  const ship = new MeshBuilder(); ship.cone(0, 0, 0, 0.35, 0.55, [0.9, 0.9, 1], 0, 12, true)
  const mShip = R.mesh(ship)
  const mDome = R.mesh(makeDome([[0, [0.02, 0.02, 0.1]], [0.5, [0.1, 0.06, 0.25]], [1, [0.02, 0.02, 0.08]]], 90))
  const stars = makeStars(mulberry32(7), 400, 85)
  sh.light = [0.3, 0.6, 0.8]; sh.fog = 70; sh.fogc = [0.03, 0.02, 0.1]

  let rng = mulberry32(sh.ctx.seed)
  let walls: Wall[] = []
  let sx = 0, sy = 0, vx = 0, vy = 0, z = 0, passed = 0, speed = 0, nextZ = -30
  let tx = 0, ty = 0, usePtr = false, ptrAt = 0
  let flash = 0, toastT = 0, bump = 0
  const model = newMat()

  const holeNow = () => Math.max(cfg.holeMin, cfg.hole0 - passed * 0.012)
  const addWall = () => {
    const h = holeNow(), lim = TR - h - 0.2
    const r = Math.min(lim, 0.8 + Math.min(1, passed / 25) * 2)
    const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * r
    walls.push({ z: nextZ, cx: Math.cos(a) * d, cy: Math.sin(a) * d, hole: h, passed: false, hue: rng() })
    nextZ -= GAP
  }
  const reset = () => {
    rng = mulberry32(sh.ctx.seed)
    walls = []; sx = sy = vx = vy = 0; z = 0; passed = 0; speed = cfg.v0; nextZ = -34
    tx = ty = 0; usePtr = false; flash = 0; toastT = 0; bump = 0
    while (nextZ > z - 160) addWall()
  }

  return {
    help: 'Flèches / ZQSD ou souris / doigt : pilote le vaisseau et passe dans chaque ouverture. Les cloisons ne pardonnent pas.',
    reset,
    update(dt) {
      let ix = 0, iy = 0
      const k = sh.keys
      if (k.has('ArrowLeft') || k.has('KeyA')) ix -= 1
      if (k.has('ArrowRight') || k.has('KeyD')) ix += 1
      if (k.has('ArrowUp') || k.has('KeyW')) iy += 1
      if (k.has('ArrowDown') || k.has('KeyS')) iy -= 1
      speed = Math.min(cfg.vmax, cfg.v0 + passed * 0.35)
      if (ix || iy) { usePtr = false; vx = damp(vx, ix * cfg.steer * 0.55, 6, dt); vy = damp(vy, iy * cfg.steer * 0.55, 6, dt) }
      else if (usePtr) { vx = damp(vx, (tx - sx) * 6, 8, dt); vy = damp(vy, (ty - sy) * 6, 8, dt) }
      else { vx = damp(vx, 0, 6, dt); vy = damp(vy, 0, 6, dt) }
      sx += vx * dt; sy += vy * dt
      const rr = Math.hypot(sx, sy), lim = TR - 0.5
      if (rr > lim) { sx *= lim / rr; sy *= lim / rr; bump = 0.2 }
      const nz = z - speed * dt
      for (const w of walls) {
        if (!w.passed && z > w.z && nz <= w.z) {
          const d = Math.hypot(sx - w.cx, sy - w.cy)
          if (d > w.hole - 0.32) { flash = 1; sh.end(passed, `${passed} cloison${passed > 1 ? 's' : ''} franchie${passed > 1 ? 's' : ''}`, 1.1); return }
          w.passed = true; passed++; sh.score(passed); toastT = 0.5
        }
      }
      z = nz
      walls = walls.filter((w) => w.z > z - 20)
      while (nextZ > z - 160) addWall()
      flash = Math.max(0, flash - dt * 2); bump = Math.max(0, bump - dt); toastT = Math.max(0, toastT - dt)
    },
    idle(dt) { z -= dt * 4; flash = Math.max(0, flash - dt) },
    draw(t) {
      sh.camera([sx * 0.85, sy * 0.85 + 0.15, z + 2.4], [sx * 0.5 + vx * 0.2, sy * 0.5 + vy * 0.2, z - 18], [0, 1, 0], 1.15, 0.1, 200)
      sh.R.clear(0.02, 0.02, 0.08, 1)
      sh.sky(mDome)
      sh.stars(stars, 400, 1.6)
      // anneaux guides
      const base = Math.floor(z / 6) * 6
      for (let i = 0; i < 26; i++) {
        const gz = base - i * 6
        compose(model, 0, 0, gz, 0, 0, 0)
        sh.draw(mGuide, model, [1, 1, 1], [0.1, 0.25, 0.7 * (1 - i / 26)], 90)
      }
      for (const w of walls) {
        const c: Vec3 = [0.4 + w.hue * 0.5, 0.5, 1 - w.hue * 0.5]
        compose(model, w.cx, w.cy, w.z, 0, 0, 0, 1, 1, 1)
        // cloison : trou centré en (cx,cy), trou agrandi à la bonne taille par mise à l'échelle de l'anneau interne
        const s = w.hole
        compose(model, w.cx, w.cy, w.z, 0, 0, 0, s, s, 1)
        sh.draw(mWall, model, [0.9, 0.9, 1], [0.05, 0.03, 0.1], 100)
        compose(model, w.cx, w.cy, w.z + 0.01, 0, 0, 0, w.hole, w.hole, w.hole)
        sh.draw(mRing, model, [1, 1, 1], [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8], 100)
      }
      compose(model, sx, sy - 0.55, z - 4.2, -Math.PI / 2 + vy * 0.03, 0, -vx * 0.08, 0.55, 0.55, 0.55)
      sh.draw(mShip, model, [1, 1, 1], [0.1, 0.1, 0.3], 100)
      void t
    },
    hud(g, W, H) {
      const u = sh.u
      chip(g, 12, 12, u * 7.4, u * 2.2)
      txt(g, `Cloisons : ${passed}`, 12 + u * 0.8, 12 + u * 1.5, u * 1.2, '#fff')
      chip(g, W - 12 - u * 6.2, 12, u * 6.2, u * 2.2)
      txt(g, `${Math.round(speed * 4)} km/h`, W - 12 - u * 0.8, 12 + u * 1.5, u * 1.05, '#9ec3ff', 'right')
      if (toastT > 0) txt(g, '+1', W / 2, H * 0.3, u * 2, '#ffd76a', 'center', 800, toastT * 2)
      if (flash > 0) { g.fillStyle = `rgba(255,60,80,${flash * 0.45})`; g.fillRect(0, 0, W, H) }
      // réticule
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.5; g.beginPath(); g.arc(W / 2, H / 2, u * 1.3, 0, Math.PI * 2); g.stroke()
    },
    pointer(kind, p) {
      if (kind === 'up') { ptrAt = 0; return }
      const nx = (p.x / sh.W - 0.5) * 2, ny = (0.5 - p.y / sh.H) * 2
      tx = clamp(nx * TR * 0.9, -TR + 0.5, TR - 0.5); ty = clamp(ny * TR * 0.9, -TR + 0.5, TR - 0.5)
      usePtr = true; ptrAt = 1
      void ptrAt
    },
  }
}

export const TUNNEL3D: SoloGame = {
  id: 'tunnel3d',
  name: 'Tunnel',
  icon: '',
  desc: 'Vole dans un tunnel et passe dans l’ouverture de chaque cloison. L’ouverture rétrécit et la vitesse monte. Score = cloisons franchies.',
  controls: 'Flèches ou ZQSD / souris ou doigt pour piloter',
  kind: '3d',
  unit: 'cloisons',
  maxScore: 1000,
  start: (ctx) => runShell(ctx, 'Tunnel', make),
}

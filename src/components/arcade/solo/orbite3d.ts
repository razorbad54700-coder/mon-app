// Orbite : un vaisseau en orbite autour d'un soleil esquive des astéroïdes et ramasse des étoiles.
import { chip, clamp, compose, damp, makeDome, makeStars, mulberry32, newMat, runShell, txt, MeshBuilder, type Impl, type MakeImpl, type Shell, type Vec3 } from './shell3d'
import type { SoloGame } from './types'

const CFG = {
  facile: { rate: 0.9, speed: 9, v: 1.5 },
  normal: { rate: 1.3, speed: 12, v: 1.8 },
  difficile: { rate: 1.9, speed: 15, v: 2.1 },
} as const
type Rock = { p: Vec3; v: Vec3; s: number; rot: number; spin: number }
type Star = { p: Vec3; life: number }

const norm = (a: Vec3): Vec3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

const make: MakeImpl = (sh: Shell): Impl => {
  const R = sh.R
  const cfg = CFG[sh.ctx.difficulty] ?? CFG.normal
  const sunB = new MeshBuilder(); sunB.sphere(0, 0, 0, 2.2, [1, 0.8, 0.3], 1, 18, 12)
  const mSun = R.mesh(sunB)
  const shipB = new MeshBuilder(); shipB.sphere(0, 0, 0, 0.45, [0.5, 0.85, 1], 0, 12, 8); shipB.box(0, 0, 0.1, 0.8, 0.05, 0.3, [0.9, 0.95, 1], 0); shipB.sphere(0, 0, 0.5, 0.2, [1, 0.5, 0.3], 1, 8, 6)
  const mShip = R.mesh(shipB)
  const rockB = new MeshBuilder(); rockB.sphere(0, 0, 0, 1, [0.55, 0.45, 0.4], 2, 7, 5)
  const mRock = R.mesh(rockB)
  const starB = new MeshBuilder(); starB.gem(0, 0, 0, 0.35, 0.55, [1, 0.9, 0.3], 1)
  const mStar = R.mesh(starB)
  const mDome = R.mesh(makeDome([[0, [0.02, 0.02, 0.08]], [0.5, [0.08, 0.05, 0.2]], [1, [0.02, 0.03, 0.1]]], 90))
  const bg = makeStars(mulberry32(11), 600, 85)
  sh.light = [0, 0, 0]; sh.fog = 120; sh.fogc = [0.02, 0.02, 0.06]

  let rng = mulberry32(sh.ctx.seed)
  let pos: Vec3 = [0, 0, 7], head: Vec3 = [1, 0, 0], alt = 7
  let rocks: Rock[] = [], stars: Star[] = []
  let t = 0, got = 0, spawnT = 0, starT = 0, flash = 0, toast = 0
  let joy: { id: number; x0: number; y0: number; x: number; y: number } | null = null
  let camUp: Vec3 = [0, 1, 0]
  const model = newMat()

  const score = () => Math.floor(t * 10) + got * 50
  const spawnRock = () => {
    const a = rng() * Math.PI * 2, e = (rng() - 0.5) * 2
    const dir = norm([Math.cos(a) * Math.sqrt(1 - e * e), e, Math.sin(a) * Math.sqrt(1 - e * e)])
    const from: Vec3 = [dir[0] * 34, dir[1] * 34, dir[2] * 34]
    // vise vaguement la zone de l'orbite (avec de l'erreur) ; plus rapide avec le temps
    const aim: Vec3 = [pos[0] + (rng() - 0.5) * 9, pos[1] + (rng() - 0.5) * 9, pos[2] + (rng() - 0.5) * 9]
    const d = norm([aim[0] - from[0], aim[1] - from[1], aim[2] - from[2]])
    const sp = cfg.speed + Math.min(8, t * 0.12) + rng() * 3
    rocks.push({ p: from, v: [d[0] * sp, d[1] * sp, d[2] * sp], s: 0.5 + rng() * 0.8, rot: rng() * 6, spin: (rng() - 0.5) * 3 })
  }
  const spawnStar = () => {
    const a = rng() * Math.PI * 2, e = (rng() - 0.5) * 1.6
    const r = 5.5 + rng() * 3.5
    const d = norm([Math.cos(a) * Math.sqrt(1 - e * e), e, Math.sin(a) * Math.sqrt(1 - e * e)])
    stars.push({ p: [d[0] * r, d[1] * r, d[2] * r], life: 14 })
  }
  const reset = () => {
    rng = mulberry32(sh.ctx.seed)
    pos = [0, 0, 7]; head = [1, 0, 0]; alt = 7; rocks = []; stars = []; t = 0; got = 0; spawnT = 1.2; starT = 0.5; flash = 0; toast = 0; joy = null; camUp = [0, 1, 0]
    for (let i = 0; i < 3; i++) spawnStar()
  }

  return {
    help: 'Flèches ou ZQSD / glisse le doigt : tourne autour du soleil (gauche, droite) et change d’altitude (haut, bas). Évite les astéroïdes, attrape les étoiles.',
    reset,
    update(dt) {
      t += dt
      const k = sh.keys
      let turn = 0, up = 0
      if (k.has('ArrowLeft') || k.has('KeyA')) turn += 1
      if (k.has('ArrowRight') || k.has('KeyD')) turn -= 1
      if (k.has('ArrowUp') || k.has('KeyW')) up += 1
      if (k.has('ArrowDown') || k.has('KeyS')) up -= 1
      if (joy) { turn -= clamp((joy.x - joy.x0) / 50, -1, 1); up += clamp((joy.y0 - joy.y) / 50, -1, 1) }
      // la position avance le long du grand cercle défini par le cap
      const r = Math.hypot(pos[0], pos[1], pos[2])
      const n = norm(pos)
      head = norm([head[0] - n[0] * dot(head, n), head[1] - n[1] * dot(head, n), head[2] - n[2] * dot(head, n)])
      // virage : rotation du cap autour de la normale
      const ta = turn * 2.0 * dt, side = cross(n, head)
      head = norm([head[0] * Math.cos(ta) + side[0] * Math.sin(ta), head[1] * Math.cos(ta) + side[1] * Math.sin(ta), head[2] * Math.cos(ta) + side[2] * Math.sin(ta)])
      const ang = (cfg.v * 4.2 * dt) / r
      const np: Vec3 = [n[0] * Math.cos(ang) + head[0] * Math.sin(ang), n[1] * Math.cos(ang) + head[1] * Math.sin(ang), n[2] * Math.cos(ang) + head[2] * Math.sin(ang)]
      head = norm([head[0] * Math.cos(ang) - n[0] * Math.sin(ang), head[1] * Math.cos(ang) - n[1] * Math.sin(ang), head[2] * Math.cos(ang) - n[2] * Math.sin(ang)])
      alt = clamp(alt + up * 4 * dt, 4.5, 10)
      pos = [np[0] * alt, np[1] * alt, np[2] * alt]
      // astéroïdes
      spawnT -= dt
      if (spawnT <= 0) { spawnRock(); spawnT = Math.max(0.25, 1 / (cfg.rate + t * 0.025)) }
      for (const o of rocks) {
        o.p = [o.p[0] + o.v[0] * dt, o.p[1] + o.v[1] * dt, o.p[2] + o.v[2] * dt]; o.rot += o.spin * dt
        if (Math.hypot(o.p[0] - pos[0], o.p[1] - pos[1], o.p[2] - pos[2]) < o.s + 0.45) { flash = 1; sh.end(score(), `${Math.floor(t)} s, ${got} étoile${got > 1 ? 's' : ''}`, 1.1); return }
        if (Math.hypot(o.p[0], o.p[1], o.p[2]) < 2.6 + o.s) { o.v = [0, 0, 0]; o.s = 0 }
      }
      rocks = rocks.filter((o) => o.s > 0 && Math.hypot(o.p[0], o.p[1], o.p[2]) < 60)
      // étoiles
      starT -= dt
      if (starT <= 0 && stars.length < 4) { spawnStar(); starT = 2.2 }
      for (const s of stars) {
        s.life -= dt
        if (Math.hypot(s.p[0] - pos[0], s.p[1] - pos[1], s.p[2] - pos[2]) < 1.2) { got++; s.life = 0; toast = 0.7 }
      }
      stars = stars.filter((s) => s.life > 0)
      flash = Math.max(0, flash - dt * 2); toast = Math.max(0, toast - dt)
      sh.score(score())
    },
    idle(dt) { t += dt * 0.2; flash = Math.max(0, flash - dt) },
    draw(tt) {
      // caméra de poursuite : derrière et au-dessus du vaisseau
      const n = norm(pos)
      camUp = n
      const back = 3.8, high = 2.2
      const eye: Vec3 = [pos[0] - head[0] * back + n[0] * high, pos[1] - head[1] * back + n[1] * high, pos[2] - head[2] * back + n[2] * high]
      const at: Vec3 = [pos[0] + head[0] * 4 - n[0] * 1.8, pos[1] + head[1] * 4 - n[1] * 1.8, pos[2] + head[2] * 4 - n[2] * 1.8]
      sh.camera(eye, at, camUp, 1.1, 0.1, 200)
      sh.R.clear(0.02, 0.02, 0.06, 1)
      sh.sky(mDome)
      sh.stars(bg, 600, 1.7)
      compose(model, 0, 0, 0, 0, tt * 0.1, 0, 1 + Math.sin(tt * 2) * 0.02)
      sh.draw(mSun, model, [1, 1, 1], [0.9, 0.55, 0.1], 1e6)
      // vaisseau orienté selon le cap
      const f = head, up = n
      const rgt = norm(cross(up, f))
      model.set([rgt[0], rgt[1], rgt[2], 0, up[0], up[1], up[2], 0, f[0], f[1], f[2], 0, pos[0], pos[1], pos[2], 1])
      sh.draw(mShip, model, [1, 1, 1], [0.05, 0.1, 0.25], 1e6)
      for (const o of rocks) { compose(model, o.p[0], o.p[1], o.p[2], o.rot, o.rot * 0.7, 0, o.s); sh.draw(mRock, model, [1, 1, 1], [0.05, 0.03, 0.02], 1e6) }
      for (const s of stars) { compose(model, s.p[0], s.p[1], s.p[2], 0, tt * 3, 0); sh.draw(mStar, model, [1, 1, 1], [0.35, 0.28, 0.05], 1e6) }
    },
    hud(g, W, H) {
      const u = sh.u
      chip(g, 12, 12, u * 8.6, u * 2.2)
      txt(g, `${score()} pts   ${got} étoile${got > 1 ? 's' : ''}`, 12 + u * 0.8, 12 + u * 1.5, u * 1.15, '#fff')
      if (toast > 0) txt(g, '+50', W / 2, H * 0.3, u * 2, '#ffd76a', 'center', 800, Math.min(1, toast * 2))
      if (flash > 0) { g.fillStyle = `rgba(255,70,50,${flash * 0.45})`; g.fillRect(0, 0, W, H) }
      if (joy) {
        g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; g.beginPath(); g.arc(joy.x0, joy.y0, 46, 0, Math.PI * 2); g.stroke()
        g.fillStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.arc(clamp(joy.x, joy.x0 - 46, joy.x0 + 46), clamp(joy.y, joy.y0 - 46, joy.y0 + 46), 18, 0, Math.PI * 2); g.fill()
      }
    },
    pointer(kind, p) {
      if (kind === 'down') joy = { id: p.id, x0: p.x, y0: p.y, x: p.x, y: p.y }
      else if (kind === 'move' && joy && joy.id === p.id) { joy.x = p.x; joy.y = p.y }
      else if (kind === 'up') joy = null
    },
  }
}

void damp
export const ORBITE3D: SoloGame = {
  id: 'orbite3d',
  name: 'Orbite',
  icon: '',
  desc: 'Tu orbites autour d’un soleil. Esquive les astéroïdes qui arrivent de toutes les directions et attrape les étoiles. Score = temps survécu × 10 + 50 par étoile.',
  controls: 'Flèches ou ZQSD / glisse le doigt',
  kind: '3d',
  unit: 'pts',
  maxScore: 100000,
  start: (ctx) => runShell(ctx, 'Orbite', make),
}

// Labyrinthe 3D : première personne, trois clés à ramasser puis la sortie. Score = secondes.
import { chip, clamp, compose, hsl, makeDome, newMat, runShell, txt, MeshBuilder, mulberry32, type Impl, type MakeImpl, type Shell, type Vec3 } from './shell3d'
import type { SoloGame } from './types'

const C = 4 // taille d'une cellule
const T = 0.22 // demi-épaisseur des murs
const SIZES = { facile: 7, normal: 11, difficile: 15 } as const
type Rect = { x0: number; z0: number; x1: number; z1: number }

const make: MakeImpl = (sh: Shell): Impl => {
  const R = sh.R
  const N = SIZES[sh.ctx.difficulty] ?? 11
  const rng = mulberry32(sh.ctx.seed)
  // --- génération (DFS) ---
  const open = new Set<string>() // passages ouverts entre cellules
  const key = (a: number, b: number, c: number, d: number) => (a < c || (a === c && b < d) ? `${a},${b}|${c},${d}` : `${c},${d}|${a},${b}`)
  const seen = new Uint8Array(N * N)
  const stack: [number, number][] = [[0, 0]]
  seen[0] = 1
  while (stack.length) {
    const [x, y] = stack[stack.length - 1]
    const nb: [number, number][] = []
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx, ny = y + dy
      if (nx >= 0 && ny >= 0 && nx < N && ny < N && !seen[ny * N + nx]) nb.push([nx, ny])
    }
    if (!nb.length) { stack.pop(); continue }
    const [nx, ny] = nb[Math.floor(rng() * nb.length)]
    open.add(key(x, y, nx, ny)); seen[ny * N + nx] = 1; stack.push([nx, ny])
  }
  // quelques passages en plus pour éviter un parcours trop linéaire
  for (let i = 0; i < N; i++) {
    const x = Math.floor(rng() * (N - 1)), y = Math.floor(rng() * N)
    open.add(key(x, y, x + 1, y))
  }
  const walls: Rect[] = []
  const mb = new MeshBuilder()
  const L = N * C
  const add = (x0: number, z0: number, x1: number, z1: number, hue: number) => {
    walls.push({ x0, z0, x1, z1 })
    mb.box((x0 + x1) / 2, 1.5, (z0 + z1) / 2, (x1 - x0) / 2, 1.5, (z1 - z0) / 2, hsl(hue, 0.4, 0.62), 2)
  }
  for (let y = 0; y <= N; y++) for (let x = 0; x < N; x++) {
    if (y === 0 || y === N || !open.has(key(x, y - 1, x, y))) add(x * C - T, y * C - T, (x + 1) * C + T, y * C + T, 0.6 + ((x + y) % 5) * 0.03)
  }
  for (let x = 0; x <= N; x++) for (let y = 0; y < N; y++) {
    if (x === 0 || x === N || !open.has(key(x - 1, y, x, y))) add(x * C - T, y * C - T, x * C + T, (y + 1) * C + T, 0.55 + ((x + y) % 5) * 0.03)
  }
  const mWalls = R.mesh(mb)
  const fb = new MeshBuilder(); fb.plane(L / 2, 0, L / 2, L / 2, L / 2, [0.16, 0.18, 0.26], 2)
  const mFloor = R.mesh(fb)
  const cb = new MeshBuilder(); cb.plane(L / 2, 3.1, L / 2, L / 2, L / 2, [0.08, 0.09, 0.15], 2)
  const mCeil = R.mesh(cb)
  const kb = new MeshBuilder(); kb.gem(0, 0, 0, 0.35, 0.6, [1, 0.8, 0.25], 1)
  const mKey = R.mesh(kb)
  const eb = new MeshBuilder(); eb.cylinder(0, 1.5, 0, 0.6, 1.5, [0.3, 1, 0.6], 1, 20, false)
  const mExit = R.mesh(eb)
  const mDome = R.mesh(makeDome([[0, [0.02, 0.02, 0.06]], [1, [0.04, 0.04, 0.1]]], 90))
  sh.light = [0.4, 0.9, 0.3]; sh.fog = 26; sh.fogc = [0.03, 0.03, 0.07]

  // clés et sortie
  const far = (n: number) => {
    const cells: [number, number][] = []
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (x + y >= N / 2 && !(x === N - 1 && y === N - 1)) cells.push([x, y])
    for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]] }
    return cells.slice(0, n)
  }
  const keyCells = far(3)
  const keys3 = keyCells.map(([x, y]) => ({ x: (x + 0.5) * C, z: (y + 0.5) * C, got: false }))
  const exit = { x: (N - 0.5) * C, z: (N - 0.5) * C }

  const startYaw = open.has(key(0, 0, 1, 0)) ? Math.PI / 2 : 0
  let px = C / 2, pz = C / 2, yaw = startYaw, bob = 0
  let got = 0, secs = 0, flashT = 0
  let joy: { id: number; x0: number; y0: number; x: number; y: number } | null = null
  const model = newMat()

  const collide = () => {
    const r = 0.55
    for (const w of walls) {
      if (Math.abs(w.x0 - px) > C + 1 && Math.abs(w.x1 - px) > C + 1) continue
      const cx = clamp(px, w.x0, w.x1), cz = clamp(pz, w.z0, w.z1)
      const dx = px - cx, dz = pz - cz, d2 = dx * dx + dz * dz
      if (d2 < r * r) {
        if (d2 > 1e-6) { const d = Math.sqrt(d2); px += (dx / d) * (r - d); pz += (dz / d) * (r - d) }
        else { const ex = Math.min(px - w.x0, w.x1 - px), ez = Math.min(pz - w.z0, w.z1 - pz); if (ex < ez) px += px < (w.x0 + w.x1) / 2 ? -(ex + r) : ex + r; else pz += pz < (w.z0 + w.z1) / 2 ? -(ez + r) : ez + r }
      }
    }
  }

  return {
    help: 'Flèches / ZQSD ou glisse le doigt : tourne et avance. Ramasse les 3 clés dorées, puis rejoins la colonne verte de la sortie.',
    reset() { px = C / 2; pz = C / 2; yaw = startYaw; got = 0; secs = 0; flashT = 0; keys3.forEach((k) => { k.got = false }); joy = null },
    update(dt) {
      secs += dt
      const k = sh.keys
      let turn = 0, fwd = 0
      if (k.has('ArrowLeft') || k.has('KeyA')) turn -= 1
      if (k.has('ArrowRight') || k.has('KeyD')) turn += 1
      if (k.has('ArrowUp') || k.has('KeyW')) fwd += 1
      if (k.has('ArrowDown') || k.has('KeyS')) fwd -= 1
      if (joy) { turn += clamp((joy.x - joy.x0) / 60, -1, 1) * 1.1; fwd += clamp((joy.y0 - joy.y) / 60, -1, 1) }
      yaw += turn * 2.3 * dt
      const sp = 4.6 * clamp(fwd, -1, 1)
      px += Math.sin(yaw) * sp * dt; pz += Math.cos(yaw) * sp * dt
      collide()
      bob += Math.abs(sp) * dt * 2.4
      for (const q of keys3) if (!q.got && Math.hypot(q.x - px, q.z - pz) < 1.3) { q.got = true; got++; flashT = 0.8 }
      if (got === 3 && Math.hypot(exit.x - px, exit.z - pz) < 1.5) { sh.end(Math.max(1, Math.ceil(secs)), `Sorti en ${Math.ceil(secs)} s`, 0.6); return }
      flashT = Math.max(0, flashT - dt)
      sh.score(Math.ceil(secs))
    },
    idle(dt) { yaw += dt * 0.3 },
    draw(t) {
      const ey = 1.55 + Math.sin(bob) * 0.05
      sh.camera([px, ey, pz], [px + Math.sin(yaw), ey, pz + Math.cos(yaw)], [0, 1, 0], 1.25, 0.1, 120)
      sh.R.clear(0.03, 0.03, 0.07, 1)
      sh.sky(mDome)
      compose(model, 0, 0, 0, 0, 0, 0); sh.draw(mFloor, model)
      sh.draw(mCeil, model)
      sh.draw(mWalls, model)
      for (const q of keys3) if (!q.got) { compose(model, q.x, 1.1 + Math.sin(t * 2 + q.x) * 0.12, q.z, 0, t * 2, 0); sh.draw(mKey, model, [1, 1, 1], [0.25, 0.2, 0.05]) }
      compose(model, exit.x, 0, exit.z, 0, 0, 0)
      sh.draw(mExit, model, [1, 1, 1], got === 3 ? [0.1, 0.5, 0.25] : [0.02, 0.1, 0.06])
    },
    hud(g, W, H) {
      const u = sh.u
      chip(g, 12, 12, u * 9.5, u * 2.2)
      txt(g, `Clés ${got} / 3   ${Math.floor(secs)} s`, 12 + u * 0.8, 12 + u * 1.5, u * 1.15, '#fff')
      // minicarte
      const ms = Math.min(W, H) * 0.28, mx = W - ms - 12, my = 12, k = ms / (N * C)
      g.fillStyle = 'rgba(8,8,20,0.7)'; g.fillRect(mx, my, ms, ms)
      g.strokeStyle = 'rgba(180,190,255,0.85)'; g.lineWidth = 1.4; g.beginPath()
      for (const w of walls) { const a = mx + w.x0 * k, b = my + w.z0 * k; g.rect(a, b, Math.max(1.2, (w.x1 - w.x0) * k), Math.max(1.2, (w.z1 - w.z0) * k)) }
      g.stroke()
      for (const q of keys3) if (!q.got) { g.fillStyle = '#ffd24a'; g.fillRect(mx + q.x * k - 3, my + q.z * k - 3, 6, 6) }
      g.fillStyle = got === 3 ? '#3dffa0' : '#2a7a58'; g.fillRect(mx + exit.x * k - 4, my + exit.z * k - 4, 8, 8)
      g.fillStyle = '#fff'; g.beginPath(); g.arc(mx + px * k, my + pz * k, 3.5, 0, Math.PI * 2); g.fill()
      g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(mx + px * k, my + pz * k); g.lineTo(mx + (px + Math.sin(yaw) * 3) * k, my + (pz + Math.cos(yaw) * 3) * k); g.stroke()
      if (flashT > 0) txt(g, got === 3 ? 'Va vers la sortie' : 'Clé !', W / 2, H * 0.3, u * 1.8, '#ffd76a', 'center', 800, Math.min(1, flashT * 2))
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

export const LABYRINTHE3D: SoloGame = {
  id: 'labyrinthe3d',
  name: 'Labyrinthe 3D',
  icon: '',
  desc: 'Trouve les 3 clés dans un labyrinthe vu à la première personne, puis la sortie. Même labyrinthe pour tous les joueurs du défi : le plus rapide gagne. La difficulté règle la taille (7, 11 ou 15 cases).',
  controls: 'Flèches ou ZQSD / glisse le doigt ou la souris',
  kind: '3d',
  unit: 's',
  lowerIsBetter: true,
  maxScore: 3600,
  start: (ctx) => runShell(ctx, 'Labyrinthe 3D', make),
}

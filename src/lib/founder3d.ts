// Scène 3D de l'arrivée du fondateur : une couronne en or chute, frappe le sol, onde de choc + étincelles, caméra qui tourne.
import { createRenderer, m4, MeshBuilder, type Vec3 } from './gl3d'

export const F3D_DURATION = 8
export const F3D_IMPACT = 1.5

const GOLD: Vec3 = [1, 0.8, 0.28]
const GOLD_DK: Vec3 = [0.8, 0.52, 0.08]

function crownMesh(): MeshBuilder {
  const b = new MeshBuilder()
  const K = 8 // pointes
  const N = K * 2
  const Ro = 1, Ri = 0.9
  const hPeak = 1.15, hValley = 0.62
  const top = (i: number) => (i % 2 === 0 ? hPeak : hValley)
  const pt = (r: number, i: number, y: number): Vec3 => {
    const a = (i / N) * Math.PI * 2
    return [Math.cos(a) * r, y, Math.sin(a) * r]
  }
  const nrm = (i: number, s: number): Vec3 => {
    const a = (i / N) * Math.PI * 2
    return [Math.cos(a) * s, 0.12, Math.sin(a) * s]
  }
  for (let i = 0; i < N; i++) {
    const j = i + 1
    const c = i % 2 === 0 ? GOLD : GOLD_DK
    // paroi extérieure et intérieure (normales radiales lissées)
    b.quad(pt(Ro, i, 0), pt(Ro, j, 0), pt(Ro, j, top(j)), pt(Ro, i, top(i)), c, 0, nrm(i, 1), nrm(j, 1), nrm(j, 1), nrm(i, 1))
    b.quad(pt(Ri, j, 0), pt(Ri, i, 0), pt(Ri, i, top(i)), pt(Ri, j, top(j)), GOLD_DK, 0, nrm(j, -1), nrm(i, -1), nrm(i, -1), nrm(j, -1))
    // tranche supérieure
    b.quad(pt(Ri, i, top(i)), pt(Ri, j, top(j)), pt(Ro, j, top(j)), pt(Ro, i, top(i)), GOLD, 0)
    // dessous
    b.quad(pt(Ri, i, 0), pt(Ro, i, 0), pt(Ro, j, 0), pt(Ri, j, 0), GOLD_DK, 0)
  }
  // billes sur chaque pointe
  for (let i = 0; i < N; i += 2) {
    const p = pt(0.95, i, hPeak + 0.06)
    b.sphere(p[0], p[1], p[2], 0.1, [1, 0.95, 0.85], 1)
  }
  // bandeau de gemmes
  for (let i = 0; i < N; i++) {
    const p = pt(Ro + 0.02, i, 0.3)
    const col: Vec3 = i % 4 === 0 ? [0.95, 0.1, 0.25] : i % 4 === 2 ? [0.15, 0.5, 1] : [0.2, 0.95, 0.7]
    b.gem(p[0], p[1], p[2], 0.07, 0.13, col, 1)
  }
  // grosse gemme centrale avant
  b.gem(Ro + 0.04, 0.3, 0, 0.12, 0.22, [1, 0.15, 0.4], 1)
  return b
}

function gridLines(size: number, step: number, y: number): number[] {
  const p: number[] = []
  for (let v = -size; v <= size + 0.001; v += step) {
    p.push(v, y, -size, v, y, size)
    p.push(-size, y, v, size, y, v)
  }
  return p
}

function ringTris(r0: number, r1: number, seg = 64): number[] {
  const p: number[] = []
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, c = ((i + 1) / seg) * Math.PI * 2
    const A: Vec3 = [Math.cos(a) * r0, 0, Math.sin(a) * r0], B: Vec3 = [Math.cos(c) * r0, 0, Math.sin(c) * r0]
    const C: Vec3 = [Math.cos(c) * r1, 0, Math.sin(c) * r1], D: Vec3 = [Math.cos(a) * r1, 0, Math.sin(a) * r1]
    p.push(...A, ...B, ...C, ...A, ...C, ...D)
  }
  return p
}

type Spark = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; hue: number }

export type Scene3D = { stop: () => void; flash: (t: number) => number }

// Démarre la scène sur le canvas. `onFlash(v)` reçoit l'intensité (0..1) du flash blanc au moment de l'impact.
export function startFounder3D(canvas: HTMLCanvasElement, onFlash: (v: number) => void, onEnd: () => void): Scene3D | null {
  const R = createRenderer(canvas)
  if (!R) return null
  const crown = R.mesh(crownMesh())
  const grid = R.lines(gridLines(24, 1, 0))
  const ring = R.lines(ringTris(0.96, 1, 64))
  const sparks: Spark[] = []
  const buf = new Float32Array(1400 * 7)
  const t0 = performance.now()
  let raf = 0
  let alive = true
  let impacted = false
  let last = 0

  const burst = (n: number, speed: number, y: number) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const up = 0.3 + Math.random() * 0.9
      const s = speed * (0.35 + Math.random() * 0.9)
      sparks.push({ x: Math.cos(a) * 0.8, y, z: Math.sin(a) * 0.8, vx: Math.cos(a) * s, vy: up * s, vz: Math.sin(a) * s, life: 0, max: 0.9 + Math.random() * 1.6, hue: Math.random() })
    }
  }

  const frame = (now: number) => {
    if (!alive) return
    const t = (now - t0) / 1000
    const dt = Math.min(0.05, last ? t - last : 0.016)
    last = t
    R.resize()
    const aspect = canvas.width / canvas.height
    const fade = Math.min(1, Math.max(0, (F3D_DURATION - t) / 0.8))

    // --- couronne : chute, rebond, lévitation ---
    let y: number, squash = 1
    if (t < F3D_IMPACT) {
      const k = t / F3D_IMPACT
      y = 0.25 + 11 * (1 - k * k)
    } else {
      const u = t - F3D_IMPACT
      y = 0.25 + Math.abs(Math.sin(u * 5.2)) * 0.9 * Math.exp(-u * 2.4) + Math.min(1, u / 2.2) * 0.35 + Math.sin(t * 1.6) * 0.06
      squash = 1 - 0.28 * Math.exp(-u * 9) * Math.cos(u * 18)
    }
    const spin = t < F3D_IMPACT ? t * t * 5 : F3D_IMPACT * F3D_IMPACT * 5 + (t - F3D_IMPACT) * 1.1
    const wobble = t < F3D_IMPACT ? (1 - t / F3D_IMPACT) * 0.45 : 0
    const model = m4.mul(m4.translate(0, y, 0), m4.mul(m4.rotX(wobble), m4.mul(m4.rotY(spin), m4.scale(1.25, 1.25 * squash, 1.25))))

    // --- caméra : rapprochement puis orbite lente + secousse à l'impact ---
    const since = t - F3D_IMPACT
    const shake = since > 0 && since < 0.8 ? Math.exp(-since * 5) * 0.28 : 0
    const dist = t < F3D_IMPACT ? 12 - t * 2 : 9 - Math.min(1, since / 2.5) * 3.2
    const az = 0.5 + t * 0.32
    const eye: Vec3 = [Math.sin(az) * dist + (Math.random() - 0.5) * shake, 2.4 - Math.min(1, since / 3) * 0.6 + (Math.random() - 0.5) * shake, Math.cos(az) * dist]
    const view = m4.lookAt(eye, [0, t < F3D_IMPACT ? 1.5 : 1.0, 0], [0, 1, 0])
    const vp = m4.mul(m4.perspective(0.9, aspect, 0.1, 80), view)
    const light: Vec3 = [Math.sin(t * 0.8) * 2, 3, Math.cos(t * 0.8) * 2 + 2]

    R.clear(0, 0, 0, 0)
    R.drawFlat({ buf: grid.buf, count: grid.count }, vp, [0.2, 0.7, 1, 0.55 * fade], 'lines', 34)
    // ondes de choc
    if (since > 0) {
      for (let w = 0; w < 3; w++) {
        const s = since - w * 0.28
        if (s <= 0) continue
        const r = s * 11
        const a = Math.max(0, 1 - s / 2.2) * fade
        R.drawFlat(ring, m4.mul(vp, m4.scale(r, 1, r)), [1, 0.78 + w * 0.06, 0.3 + w * 0.2, 0.9 * a], 'tris', 60)
      }
    }
    // halo de lumière sous la couronne
    if (since > -0.1) R.drawFlat(ring, m4.mul(vp, m4.scale(1.9 + Math.sin(t * 3) * 0.1, 1, 1.9 + Math.sin(t * 3) * 0.1)), [1, 0.7, 0.2, 0.35 * fade], 'tris', 60)

    R.drawLit(crown, vp, model, eye, light, t, 70, 1)

    // --- étincelles ---
    if (!impacted && t >= F3D_IMPACT) {
      impacted = true
      burst(520, 9, 0.2)
      onFlash(1)
    }
    if (impacted && t < F3D_DURATION - 2.2 && Math.random() < 0.9) burst(3, 3.2, y + 1.1)
    let n = 0
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]
      s.life += dt
      if (s.life > s.max || s.y < -0.2) { sparks.splice(i, 1); continue }
      s.vy -= 7.5 * dt
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt
    }
    for (const s of sparks) {
      if (n >= 1400) break
      const k = 1 - s.life / s.max
      const o = n * 7
      buf[o] = s.x; buf[o + 1] = s.y; buf[o + 2] = s.z
      buf[o + 3] = 1; buf[o + 4] = 0.55 + 0.4 * s.hue * k; buf[o + 5] = 0.15 + 0.7 * (1 - k); buf[o + 6] = (0.45 + 0.9 * k) * fade
      n++
    }
    R.drawPoints(buf, n, vp, 34 * (canvas.height / 800))

    if (t >= F3D_DURATION) { alive = false; onEnd(); return }
    raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)
  return {
    stop() { alive = false; cancelAnimationFrame(raf); R.dispose() },
    flash: () => 0,
  }
}

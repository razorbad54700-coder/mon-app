// Socle commun des jeux 3D : renderer, overlay HUD 2D, boucle, entrées, pause, écran « Prêt ? », fin unique.
import { createRenderer, m4, MeshBuilder, type GpuMesh, type LitFx, type Mat4, type Renderer, type Vec3 } from '../../../lib/gl3d'
import type { SoloCtx, SoloHandle } from './types'

export type { Vec3, Mat4, GpuMesh }
export { m4, MeshBuilder }

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'

// ---------- utilitaires ----------
export function mulberry32(seed: number): () => number {
  let a = (Math.floor(Number.isFinite(seed) ? seed : 0) >>> 0) || 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** Interpolation exponentielle indépendante du framerate. */
export const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt))

/** HSL (h,s,l dans 0..1) → couleur [r,g,b] 0..1 */
export function hsl(h: number, s: number, l: number): Vec3 {
  h = ((h % 1) + 1) % 1
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const k = (n + h * 12) % 12
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return [f(0), f(8), f(4)]
}
export const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const css = (c: Vec3, a = 1) => `rgba(${Math.round(clamp(c[0], 0, 1) * 255)},${Math.round(clamp(c[1], 0, 1) * 255)},${Math.round(clamp(c[2], 0, 1) * 255)},${a})`

// ---------- matrices sans allocation ----------
/** o = a * b  (o ne doit pas être a ni b) */
export function mulTo(o: Mat4, a: Mat4, b: Mat4): Mat4 {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3]
    for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b0 + a[4 + r] * b1 + a[8 + r] * b2 + a[12 + r] * b3
  }
  return o
}
/** o = T(x,y,z) * Ry(ry) * Rx(rx) * Rz(rz) * S(sx,sy,sz) */
export function compose(o: Mat4, x: number, y: number, z: number, rx: number, ry: number, rz: number, sx = 1, sy = sx, sz = sx): Mat4 {
  const cx = Math.cos(rx), sxn = Math.sin(rx), cy = Math.cos(ry), syn = Math.sin(ry), cz = Math.cos(rz), szn = Math.sin(rz)
  // A = Rx * Rz
  const a00 = cz, a01 = -szn, a02 = 0
  const a10 = cx * szn, a11 = cx * cz, a12 = -sxn
  const a20 = sxn * szn, a21 = sxn * cz, a22 = cx
  // R = Ry * A
  const r00 = cy * a00 + syn * a20, r01 = cy * a01 + syn * a21, r02 = cy * a02 + syn * a22
  const r10 = a10, r11 = a11, r12 = a12
  const r20 = -syn * a00 + cy * a20, r21 = -syn * a01 + cy * a21, r22 = -syn * a02 + cy * a22
  o[0] = r00 * sx; o[1] = r10 * sx; o[2] = r20 * sx; o[3] = 0
  o[4] = r01 * sy; o[5] = r11 * sy; o[6] = r21 * sy; o[7] = 0
  o[8] = r02 * sz; o[9] = r12 * sz; o[10] = r22 * sz; o[11] = 0
  o[12] = x; o[13] = y; o[14] = z; o[15] = 1
  return o
}
export const newMat = (): Mat4 => m4.ident()

// ---------- construction de décors ----------
/** Dôme de ciel dégradé (normales vers l'intérieur, émissif). stops : [t 0=zénith..1=nadir, couleur] */
export function makeDome(stops: [number, Vec3][], radius = 80, rings = 28, seg = 20): MeshBuilder {
  const b = new MeshBuilder()
  const colAt = (t: number): Vec3 => {
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        const k = (t - stops[i - 1][0]) / Math.max(1e-6, stops[i][0] - stops[i - 1][0])
        return mix3(stops[i - 1][1], stops[i][1], clamp(k, 0, 1))
      }
    }
    return stops[stops.length - 1][1]
  }
  const P = (i: number, j: number): Vec3 => {
    const th = (i / seg) * Math.PI * 2, ph = (j / rings) * Math.PI
    return [Math.cos(th) * Math.sin(ph) * radius, Math.cos(ph) * radius, Math.sin(th) * Math.sin(ph) * radius]
  }
  const N = (i: number, j: number): Vec3 => {
    const p = P(i, j)
    return [-p[0] / radius, -p[1] / radius, -p[2] / radius]
  }
  for (let j = 0; j < rings; j++) {
    const t = (1 - Math.cos(((j + 0.5) / rings) * Math.PI)) / 2
    const c = colAt(t)
    for (let i = 0; i < seg; i++) b.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), c, 3, N(i, j), N(i + 1, j), N(i + 1, j + 1), N(i, j + 1))
  }
  return b
}

/** Champ d'étoiles : n points (x,y,z,r,g,b,a) sur une sphère de rayon radius. */
export function makeStars(rng: () => number, n: number, radius: number, hueMix = 0.5): Float32Array {
  const d = new Float32Array(n * 7)
  for (let i = 0; i < n; i++) {
    const z = rng() * 2 - 1, a = rng() * Math.PI * 2, r = Math.sqrt(1 - z * z)
    const o = i * 7
    d[o] = Math.cos(a) * r * radius; d[o + 1] = z * radius; d[o + 2] = Math.sin(a) * r * radius
    const k = rng()
    const c = k < hueMix ? [0.75, 0.85, 1] : k < hueMix + 0.25 ? [1, 0.85, 0.7] : [0.9, 0.7, 1]
    const br = 0.35 + rng() * 0.65
    d[o + 3] = c[0] * br; d[o + 4] = c[1] * br; d[o + 5] = c[2] * br
    d[o + 6] = 0.35 + rng() * 0.65
  }
  return d
}

/** Cercle (lignes) dans le plan XZ, rayon 1. */
export function circleLines(seg = 96): number[] {
  const p: number[] = []
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2
    p.push(Math.cos(a), 0, Math.sin(a), Math.cos(b), 0, Math.sin(b))
  }
  return p
}
/** Disque/anneau (triangles) dans le plan XZ, de r0 à r1. */
export function ringTris(r0: number, r1: number, seg = 48): number[] {
  const p: number[] = []
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, c = ((i + 1) / seg) * Math.PI * 2
    const A = [Math.cos(a) * r0, Math.sin(a) * r0], B = [Math.cos(c) * r0, Math.sin(c) * r0]
    const C = [Math.cos(c) * r1, Math.sin(c) * r1], D = [Math.cos(a) * r1, Math.sin(a) * r1]
    p.push(A[0], 0, A[1], B[0], 0, B[1], C[0], 0, C[1], A[0], 0, A[1], C[0], 0, C[1], D[0], 0, D[1])
  }
  return p
}
/** Anneau (triangles) dans le plan XY (face à +Z). */
export function ringTrisXY(r0: number, r1: number, seg = 48): number[] {
  const p: number[] = []
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, c = ((i + 1) / seg) * Math.PI * 2
    const A = [Math.cos(a) * r0, Math.sin(a) * r0], B = [Math.cos(c) * r0, Math.sin(c) * r0]
    const C = [Math.cos(c) * r1, Math.sin(c) * r1], D = [Math.cos(a) * r1, Math.sin(a) * r1]
    p.push(A[0], A[1], 0, B[0], B[1], 0, C[0], C[1], 0, A[0], A[1], 0, C[0], C[1], 0, D[0], D[1], 0)
  }
  return p
}

// ---------- dessin 2D (HUD) ----------
export function txt(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color = '#fff', align: CanvasTextAlign = 'left', weight = 700, alpha = 1) {
  g.font = `${weight} ${Math.max(16, Math.round(size))}px ${FONT}`
  g.textAlign = align
  g.textBaseline = 'middle'
  g.globalAlpha = alpha
  g.lineJoin = 'round'
  g.lineWidth = Math.max(3, size / 5)
  g.strokeStyle = 'rgba(6,5,16,0.78)'
  g.strokeText(s, x, y)
  g.fillStyle = color
  g.fillText(s, x, y)
  g.globalAlpha = 1
}
export function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const q = Math.max(0, Math.min(r, w / 2, h / 2))
  g.beginPath()
  g.moveTo(x + q, y)
  g.arcTo(x + w, y, x + w, y + h, q)
  g.arcTo(x + w, y + h, x, y + h, q)
  g.arcTo(x, y + h, x, y, q)
  g.arcTo(x, y, x + w, y, q)
  g.closePath()
}
export function chip(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill = 'rgba(12,10,28,0.55)', stroke = 'rgba(255,255,255,0.14)') {
  rr(g, x, y, w, h, Math.min(14, h / 2))
  g.fillStyle = fill
  g.fill()
  g.lineWidth = 1.5
  g.strokeStyle = stroke
  g.stroke()
}

// ---------- coque de jeu ----------
export type PInfo = { id: number; x: number; y: number; type: string }
export type Impl = {
  /** Réinitialise la partie (appelé avant l'écran Prêt). */
  reset(): void
  /** Avance la partie (état « play » uniquement). */
  update(dt: number): void
  /** Animation d'ambiance en attente / pendant l'agonie. */
  idle?(dt: number, dying: boolean): void
  /** Rendu 3D (toujours appelé). */
  draw(t: number): void
  /** HUD 2D (toujours appelé, W/H en pixels CSS). */
  hud(g: CanvasRenderingContext2D, W: number, H: number): void
  key?(code: string, down: boolean, e: KeyboardEvent): void
  pointer?(kind: 'down' | 'move' | 'up', p: PInfo): void
  /** Ligne d'aide affichée sur l'écran Prêt. */
  help: string
}
export type Shell = {
  R: Renderer
  ctx: SoloCtx
  g: CanvasRenderingContext2D
  W: number
  H: number
  dpr: number
  u: number // taille de police de base (>= 16)
  aspect: number
  keys: Set<string>
  time: number
  state: 'ready' | 'play' | 'dying' | 'over'
  paused: boolean
  coarse: boolean
  eye: Vec3
  light: Vec3
  fog: number
  fogc: Vec3
  vp: Mat4
  /** Calcule la caméra (vp + position de l'œil). */
  camera(eye: Vec3, at: Vec3, up: Vec3, fovy: number, near: number, far: number): void
  /** Dessine un maillage éclairé avec teinte/ajout facultatifs. */
  draw(mesh: GpuMesh, model: Mat4, tint?: Vec3, add?: Vec3, fog?: number): void
  /** Dessine un dôme de ciel centré sur l'œil. */
  sky(mesh: GpuMesh, tint?: Vec3, add?: Vec3): void
  /** Étoiles fixes à l'infini (suivent l'œil). */
  stars(base: Float32Array, n: number, px: number): void
  /** Projette un point monde vers l'écran (CSS px) ; renvoie false si derrière la caméra. */
  project(x: number, y: number, z: number, out: number[]): boolean
  score(n: number): void
  end(score: number, detail: string, delay?: number): void
  rand(): number // PRNG non déterministe réservé aux effets visuels
}

export type MakeImpl = (sh: Shell) => Impl

export function runShell(ctx: SoloCtx, name: string, make: MakeImpl): SoloHandle {
  const canvas = ctx.canvas
  const parent = canvas.parentElement ?? document.body
  const ov = document.createElement('canvas')
  ov.setAttribute('aria-hidden', 'true')
  ov.style.position = 'absolute'
  ov.style.pointerEvents = 'none'
  ov.style.zIndex = '2'
  parent.appendChild(ov)
  const og = ov.getContext('2d')
  let alive = true
  let raf = 0
  const timers: number[] = []
  const prevTouch = canvas.style.touchAction
  const prevSel = canvas.style.userSelect

  const place = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const pw = Math.max(1, Math.round(w * dpr)), ph = Math.max(1, Math.round(h * dpr))
    if (ov.width !== pw || ov.height !== ph) { ov.width = pw; ov.height = ph }
    const l = canvas.offsetLeft + 'px', t = canvas.offsetTop + 'px', ws = w + 'px', hs = h + 'px'
    if (ov.style.left !== l) ov.style.left = l
    if (ov.style.top !== t) ov.style.top = t
    if (ov.style.width !== ws) ov.style.width = ws
    if (ov.style.height !== hs) ov.style.height = hs
    return { w, h, dpr }
  }
  const dispose = () => {
    alive = false
    cancelAnimationFrame(raf)
    for (const t of timers) clearTimeout(t)
    ov.remove()
    canvas.style.touchAction = prevTouch
    canvas.style.userSelect = prevSel
  }

  const R = createRenderer(canvas)
  if (!R || !og) {
    const { w, h, dpr } = place()
    if (og) {
      og.setTransform(dpr, 0, 0, dpr, 0, 0)
      og.fillStyle = '#0c0a1c'
      og.fillRect(0, 0, w, h)
      txt(og, 'WebGL indisponible', w / 2, h / 2 - 16, 26, '#ffffff', 'center')
      txt(og, 'Ton navigateur ne peut pas afficher ce jeu 3D.', w / 2, h / 2 + 22, 17, '#b8bdd6', 'center', 600)
    }
    timers.push(window.setTimeout(() => ctx.onEnd(0, 'WebGL indisponible'), 1500))
    return { stop: dispose }
  }

  // ----- état -----
  const g = og
  const keys = new Set<string>()
  let impl!: Impl
  let lastScore = NaN
  let lastScoreT = 0
  let pendingScore = 0
  let ended = false
  let dyingT = 0
  let dyingDelay = 1
  let finalScore = 0
  let finalDetail = ''
  let last = 0
  let hiddenPause = false
  const tmp4 = new Float32Array(4)
  void tmp4

  const fx: LitFx = { tint: [1, 1, 1], add: [0, 0, 0], fogc: [0, 0, 0] }
  const starBuf = new Float32Array(1024 * 7)
  const ZERO: Vec3 = [0, 0, 0]
  const ONE: Vec3 = [1, 1, 1]
  const origin = new Float32Array(16)
  const modelSky = m4.ident()

  const sh: Shell = {
    R, ctx, g, W: 1, H: 1, dpr: 1, u: 16, aspect: 1, keys, time: 0, state: 'ready', paused: false, coarse: false,
    eye: [0, 0, 0], light: [0.4, 0.8, 0.5], fog: 80, fogc: [0, 0, 0], vp: m4.ident(),
    camera(eye, at, up, fovy, near, far) {
      sh.eye = eye
      sh.vp = m4.mul(m4.perspective(fovy, sh.aspect, near, far), m4.lookAt(eye, at, up))
    },
    draw(mesh, model, tint, add, fog) {
      const t = fx.tint as Vec3, a = fx.add as Vec3
      if (tint) { t[0] = tint[0]; t[1] = tint[1]; t[2] = tint[2] } else { t[0] = t[1] = t[2] = 1 }
      if (add) { a[0] = add[0]; a[1] = add[1]; a[2] = add[2] } else { a[0] = a[1] = a[2] = 0 }
      fx.fogc = sh.fogc
      R.drawLit(mesh, sh.vp, model, sh.eye, sh.light, sh.time, fog ?? sh.fog, 1, fx)
    },
    sky(mesh, tint, add) {
      modelSky[12] = sh.eye[0]; modelSky[13] = sh.eye[1]; modelSky[14] = sh.eye[2]
      const t = fx.tint as Vec3, a = fx.add as Vec3
      const tt = tint ?? ONE, aa = add ?? ZERO
      t[0] = tt[0]; t[1] = tt[1]; t[2] = tt[2]; a[0] = aa[0]; a[1] = aa[1]; a[2] = aa[2]
      fx.fogc = ZERO
      R.drawLit(mesh, sh.vp, modelSky, sh.eye, sh.light, sh.time, 1e6, 1, fx)
    },
    stars(base, n, px) {
      const m = Math.min(n, 1024)
      const e = sh.eye
      for (let i = 0; i < m; i++) {
        const o = i * 7
        starBuf[o] = base[o] + e[0]; starBuf[o + 1] = base[o + 1] + e[1]; starBuf[o + 2] = base[o + 2] + e[2]
        starBuf[o + 3] = base[o + 3]; starBuf[o + 4] = base[o + 4]; starBuf[o + 5] = base[o + 5]; starBuf[o + 6] = base[o + 6]
      }
      // taille GL = u_size * a / w ; rayon des étoiles ≈ 90
      R.drawPoints(starBuf, m, sh.vp, px * 90 * (canvas.height / Math.max(1, sh.H)))
    },
    project(x, y, z, out) {
      const v = sh.vp
      const cx = v[0] * x + v[4] * y + v[8] * z + v[12]
      const cy = v[1] * x + v[5] * y + v[9] * z + v[13]
      const cw = v[3] * x + v[7] * y + v[11] * z + v[15]
      if (cw <= 0.01) { out[0] = cx < 0 ? -1 : 1; out[1] = 0; out[2] = cw; return false }
      out[0] = (cx / cw * 0.5 + 0.5) * sh.W
      out[1] = (1 - (cy / cw * 0.5 + 0.5)) * sh.H
      out[2] = cw
      return true
    },
    score(n) {
      const v = Math.floor(n)
      pendingScore = v
      const now = performance.now()
      if (v !== lastScore && now - lastScoreT >= 105) { lastScore = v; lastScoreT = now; ctx.onScore(v) }
    },
    end(score, detail, delay = 1) {
      if (sh.state !== 'play') return
      sh.state = 'dying'
      finalScore = score
      finalDetail = detail
      dyingDelay = delay
      dyingT = 0
    },
    rand: Math.random,
  }
  void origin
  impl = make(sh)
  impl.reset()

  // ----- entrées -----
  const isTyping = (e: Event) => {
    const t = e.target as HTMLElement | null
    return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)
  }
  const GAMEKEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'])
  const interact = (): boolean => {
    // renvoie true si l'entrée a servi à démarrer / reprendre
    if (sh.state === 'ready') { sh.state = 'play'; last = 0; return true }
    if (sh.paused) { sh.paused = false; hiddenPause = false; last = 0; return true }
    return false
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return
    if (GAMEKEYS.has(e.code)) e.preventDefault()
    if (e.repeat) { return }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Tab' || e.code === 'Escape') return
    if (interact()) { keys.clear(); return }
    keys.add(e.code)
    if (sh.state === 'play' && !sh.paused) impl.key?.(e.code, true, e)
  }
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code)
    if (sh.state === 'play') impl.key?.(e.code, false, e)
  }
  const pt = (e: PointerEvent): PInfo => {
    const r = canvas.getBoundingClientRect()
    return { id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top, type: e.pointerType }
  }
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') sh.coarse = true
    try { canvas.setPointerCapture(e.pointerId) } catch { /* ignore */ }
    e.preventDefault()
    if (interact()) return
    if (sh.state === 'play') impl.pointer?.('down', pt(e))
  }
  const onMove = (e: PointerEvent) => {
    if (sh.state === 'play' && !sh.paused) impl.pointer?.('move', pt(e))
  }
  const onUp = (e: PointerEvent) => {
    if (sh.state === 'play') impl.pointer?.('up', pt(e))
  }
  const onVis = () => {
    if (document.hidden && sh.state === 'play') { sh.paused = true; hiddenPause = true; keys.clear() }
  }
  const onBlur = () => { keys.clear() }
  const noMenu = (e: Event) => e.preventDefault()
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  document.addEventListener('visibilitychange', onVis)
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onUp)
  canvas.addEventListener('contextmenu', noMenu)
  canvas.style.touchAction = 'none'
  canvas.style.userSelect = 'none'

  const cleanup = () => {
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', onBlur)
    document.removeEventListener('visibilitychange', onVis)
    canvas.removeEventListener('pointerdown', onDown)
    canvas.removeEventListener('pointermove', onMove)
    canvas.removeEventListener('pointerup', onUp)
    canvas.removeEventListener('pointercancel', onUp)
    canvas.removeEventListener('contextmenu', noMenu)
  }

  // ----- boucle -----
  const frame = (now: number) => {
    if (!alive) return
    raf = requestAnimationFrame(frame)
    const dt = last ? Math.min(0.05, Math.max(0, (now - last) / 1000)) : 0.016
    last = now
    R.resize()
    const { w, h, dpr } = place()
    sh.W = w; sh.H = h; sh.dpr = dpr
    sh.aspect = canvas.width / Math.max(1, canvas.height)
    sh.u = clamp(Math.round(Math.min(w, h) / 22), 16, 26)

    if (sh.paused) {
      // gel total
    } else if (sh.state === 'play') {
      sh.time += dt
      impl.update(dt)
    } else if (sh.state === 'ready') {
      sh.time += dt
      impl.idle?.(dt, false)
    } else if (sh.state === 'dying') {
      sh.time += dt
      dyingT += dt
      impl.idle?.(dt, true)
      if (dyingT >= dyingDelay && !ended) {
        ended = true
        sh.state = 'over'
        ctx.onScore(finalScore)
        ctx.onEnd(finalScore, finalDetail)
      }
    } else {
      sh.time += dt
      impl.idle?.(dt, true)
    }
    void pendingScore

    impl.draw(sh.time)

    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, w, h)
    impl.hud(g, w, h)
    if (sh.state === 'ready' || sh.paused) overlayScreen(g, w, h, sh.u, name, impl.help, sh.paused, sh.time, hiddenPause)
  }
  raf = requestAnimationFrame(frame)

  return {
    stop() {
      cleanup()
      dispose()
      try { R.dispose() } catch { /* ignore */ }
    },
  }
}

function overlayScreen(g: CanvasRenderingContext2D, W: number, H: number, u: number, name: string, help: string, paused: boolean, t: number, hidden: boolean) {
  g.fillStyle = 'rgba(6,5,18,0.55)'
  g.fillRect(0, 0, W, H)
  const bw = Math.min(W - 24, 520), bh = Math.min(H - 24, u * 9.5)
  const x = (W - bw) / 2, y = (H - bh) / 2
  chip(g, x, y, bw, bh, 'rgba(18,14,42,0.82)', 'rgba(150,130,255,0.5)')
  const cx = W / 2
  txt(g, paused ? (hidden ? 'Jeu en pause' : 'Pause') : name, cx, y + bh * 0.2, u * 1.5, '#ffffff', 'center', 800)
  txt(g, paused ? 'Appuie pour reprendre' : 'Prêt ? Appuie pour commencer', cx, y + bh * 0.46, u * 1.05, '#ffd76a', 'center', 700, 0.75 + 0.25 * Math.sin(t * 4))
  // aide : coupe en lignes si trop large
  g.font = `600 ${u}px ${FONT}`
  const words = help.split(' ')
  const lines: string[] = []
  let cur = ''
  for (const wd of words) {
    const tryL = cur ? cur + ' ' + wd : wd
    if (g.measureText(tryL).width > bw - 32 && cur) { lines.push(cur); cur = wd } else cur = tryL
  }
  if (cur) lines.push(cur)
  const start = y + bh * 0.68
  lines.slice(0, 3).forEach((l, i) => txt(g, l, cx, start + i * (u + 6), u, '#c9ceea', 'center', 600))
}

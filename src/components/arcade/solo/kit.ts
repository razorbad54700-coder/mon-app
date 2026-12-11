// Petit moteur commun aux jeux d'arcade 2D : canvas HiDPI + letterboxing,
// entrées clavier / pointeur, boucle rAF, pause auto, score throttlé, fin unique.
import type { SoloCtx, SoloHandle } from './types'

export const C = {
  bg: '#0f1115',
  panel: '#14171d',
  panel2: '#1b1f27',
  panel3: '#252b36',
  line: '#2a303b',
  text: '#e8ecf3',
  dim: '#8b94a5',
  blue: '#5b8cff',
  green: '#3ddc97',
  red: '#ff5d6c',
  yellow: '#ffd166',
  purple: '#b388ff',
  cyan: '#4dd0e1',
  orange: '#ff9f5a',
  pink: '#ff6fb1',
}
export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'

export type Pt = { x: number; y: number }
export type Rect = { x: number; y: number; w: number; h: number }
export type G2 = CanvasRenderingContext2D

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
export const hit = (p: Pt, r: Rect) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h
export const rint = (rng: () => number, a: number, b: number) => a + Math.floor(rng() * (b - a + 1))
export function shuffle<T>(rng: () => number, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const t = arr[i]
    arr[i] = arr[j]
    arr[j] = t
  }
  return arr
}
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3)
export const easeBack = (t: number) => {
  t = clamp(t, 0, 1)
  const c1 = 1.9
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

// ---------- dessin ----------
export function rrect(g: G2, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  g.beginPath()
  g.moveTo(x + rr, y)
  g.lineTo(x + w - rr, y)
  g.arcTo(x + w, y, x + w, y + rr, rr)
  g.lineTo(x + w, y + h - rr)
  g.arcTo(x + w, y + h, x + w - rr, y + h, rr)
  g.lineTo(x + rr, y + h)
  g.arcTo(x, y + h, x, y + h - rr, rr)
  g.lineTo(x, y + rr)
  g.arcTo(x, y, x + rr, y, rr)
  g.closePath()
}
export function fillRR(g: G2, x: number, y: number, w: number, h: number, r: number, color: string) {
  rrect(g, x, y, w, h, r)
  g.fillStyle = color
  g.fill()
}
export function strokeRR(g: G2, x: number, y: number, w: number, h: number, r: number, color: string, lw = 2) {
  rrect(g, x, y, w, h, r)
  g.strokeStyle = color
  g.lineWidth = lw
  g.stroke()
}
export function txt(
  g: G2,
  s: string,
  x: number,
  y: number,
  size = 18,
  color: string = C.text,
  align: CanvasTextAlign = 'center',
  weight: number | string = 700,
  base: CanvasTextBaseline = 'middle',
) {
  g.font = `${weight} ${Math.max(14, size)}px ${FONT}`
  g.textAlign = align
  g.textBaseline = base
  g.fillStyle = color
  g.fillText(s, x, y)
}
export function circle(g: G2, x: number, y: number, r: number, color: string) {
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  g.fillStyle = color
  g.fill()
}
export function glow(g: G2, color: string, blur: number) {
  g.shadowColor = color
  g.shadowBlur = blur
}
export function noGlow(g: G2) {
  g.shadowBlur = 0
  g.shadowColor = 'transparent'
}
/** Fond sombre avec léger dégradé et points discrets. */
export function backdrop(g: G2, W: number, H: number, tint: string = C.blue) {
  const gr = g.createLinearGradient(0, 0, 0, H)
  gr.addColorStop(0, '#14171d')
  gr.addColorStop(1, '#0f1115')
  g.fillStyle = gr
  g.fillRect(0, 0, W, H)
  g.globalAlpha = 0.07
  g.fillStyle = tint
  for (let y = 20; y < H; y += 40) for (let x = 20; x < W; x += 40) g.fillRect(x, y, 2, 2)
  g.globalAlpha = 1
}
export function hud(g: G2, W: number, left: string, mid: string, right: string, y = 28) {
  txt(g, left, 16, y, 18, C.text, 'left', 700)
  txt(g, mid, W / 2, y, 16, C.dim, 'center', 600)
  txt(g, right, W - 16, y, 18, C.text, 'right', 700)
}
/** Écran "Prêt ?" : voile + titre + lignes d'aide. */
export function readyScreen(g: G2, W: number, H: number, title: string, lines: string[], t = 0, cy = H / 2) {
  g.fillStyle = 'rgba(10,12,16,0.72)'
  g.fillRect(0, 0, W, H)
  const bh = 90 + lines.length * 28
  fillRR(g, 30, cy - bh / 2, W - 60, bh, 18, 'rgba(27,31,39,0.96)')
  strokeRR(g, 30, cy - bh / 2, W - 60, bh, 18, C.line, 2)
  txt(g, title, W / 2, cy - bh / 2 + 36, 28, C.text)
  lines.forEach((l, i) => txt(g, l, W / 2, cy - bh / 2 + 76 + i * 28, 16, i === 0 ? C.yellow : C.dim, 'center', 600))
  const a = 0.55 + 0.45 * Math.sin(t * 4)
  g.globalAlpha = a
  txt(g, 'Appuie ou touche une touche pour commencer', W / 2, cy + bh / 2 + 34, 16, C.text, 'center', 700)
  g.globalAlpha = 1
}
// ---------- particules ----------
export type Part = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number }
export function burst(arr: Part[], x: number, y: number, n: number, color: string, speed = 160, life = 0.55, size = 3) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2
    const v = speed * (0.3 + Math.random() * 0.7)
    arr.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.6 + Math.random() * 0.4), max: life, color, size })
  }
  if (arr.length > 400) arr.splice(0, arr.length - 400)
}
export function stepParts(arr: Part[], dt: number, grav = 0) {
  for (let i = arr.length - 1; i >= 0; i--) {
    const p = arr[i]
    p.life -= dt
    if (p.life <= 0) {
      arr.splice(i, 1)
      continue
    }
    p.vy += grav * dt
    p.x += p.vx * dt
    p.y += p.vy * dt
  }
}
export function drawParts(g: G2, arr: Part[]) {
  for (const p of arr) {
    g.globalAlpha = clamp(p.life / p.max, 0, 1)
    g.fillStyle = p.color
    g.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size)
  }
  g.globalAlpha = 1
}
export function button(g: G2, r: Rect, label: string, color: string = C.blue, active = false, size = 16) {
  fillRR(g, r.x, r.y, r.w, r.h, 12, active ? color : C.panel3)
  strokeRR(g, r.x, r.y, r.w, r.h, 12, color, 2)
  txt(g, label, r.x + r.w / 2, r.y + r.h / 2 + 1, size, active ? '#0f1115' : C.text, 'center', 700)
}
export function fmtTime(sec: number) {
  const s = Math.max(0, Math.floor(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

// ---------- son ----------
export type Sfx = { beep: (freq: number, dur?: number, type?: OscillatorType, vol?: number, delay?: number) => void; close: () => void }
export function makeSfx(): Sfx {
  let ac: AudioContext | null = null
  let dead = false
  const get = () => {
    if (dead) return null
    if (!ac) {
      try {
        const A = (window as any).AudioContext || (window as any).webkitAudioContext
        if (A) ac = new A()
      } catch {
        ac = null
      }
    }
    if (ac && ac.state === 'suspended') ac.resume().catch(() => {})
    return ac
  }
  return {
    beep(freq, dur = 0.1, type = 'sine', vol = 0.12, delay = 0) {
      try {
        const a = get()
        if (!a) return
        const t0 = a.currentTime + delay
        const o = a.createOscillator()
        const gn = a.createGain()
        o.type = type
        o.frequency.value = freq
        gn.gain.setValueAtTime(0.0001, t0)
        gn.gain.exponentialRampToValueAtTime(vol, t0 + 0.012)
        gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
        o.connect(gn)
        gn.connect(a.destination)
        o.start(t0)
        o.stop(t0 + dur + 0.03)
      } catch {
        /* audio facultatif */
      }
    },
    close() {
      dead = true
      try {
        if (ac) ac.close().catch(() => {})
      } catch {
        /* rien */
      }
      ac = null
    },
  }
}

// ---------- moteur ----------
export interface Stage {
  readonly g: G2
  readonly W: number
  readonly H: number
  readonly ctx: SoloCtx
  readonly rng: () => number
  readonly reduced: boolean
  readonly sfx: Sfx
  over: boolean
  /** temps de jeu cumulé (s), hors pause */
  clock: number
  score(n: number): void
  end(finalScore: number, detail?: string, delayMs?: number): void
  shake(mag: number, dur?: number): void
  focus(): void
}
export interface Impl {
  update?(dt: number): void
  draw(g: G2): void
  key?(e: KeyboardEvent, down: boolean): boolean | void
  pointer?(kind: 'down' | 'move' | 'up', p: Pt, e: PointerEvent): void
  onPause?(): void
  dispose?(): void
}

function isEditable(t: EventTarget | null) {
  const el = t as HTMLElement | null
  if (!el || !el.tagName) return false
  const n = el.tagName
  return n === 'INPUT' || n === 'TEXTAREA' || n === 'SELECT' || el.isContentEditable
}

export function runGame(
  ctx: SoloCtx,
  W: number,
  H: number,
  build: (st: Stage) => Impl,
  opts: { realtime?: boolean } = {},
): SoloHandle {
  const canvas = ctx.canvas
  const g = canvas.getContext('2d') as G2
  const realtime = opts.realtime !== false
  let stopped = false
  let paused = false
  let raf = 0
  let endTimer: ReturnType<typeof setTimeout> | null = null
  let shakeAmp = 0
  let shakeT = 0
  let shakeDur = 0
  let pending: number | null = null
  let lastSent = Number.NaN
  let lastSentAt = -1e9

  // style du canvas (restauré à l'arrêt)
  const cs = canvas.style
  const prev = {
    aspect: cs.aspectRatio,
    touch: cs.touchAction,
    outline: cs.outline,
    sel: cs.userSelect,
    maxH: cs.maxHeight,
    display: cs.display,
    tab: canvas.getAttribute('tabindex'),
  }
  if (prev.tab === null) canvas.tabIndex = 0
  cs.touchAction = 'none'
  cs.outline = 'none'
  cs.userSelect = 'none'
  ;(cs as any).webkitUserSelect = 'none'
  ;(cs as any).webkitTapHighlightColor = 'transparent'
  if (!cs.aspectRatio) cs.aspectRatio = `${W} / ${H}`
  if (!cs.maxHeight) cs.maxHeight = '88vh'
  if (!cs.display) cs.display = 'block'

  let cw = 0
  let ch = 0
  let dpr = 1
  let scale = 1
  let ox = 0
  let oy = 0
  const resize = () => {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (w < 2 || h < 2) return
    cw = w
    ch = h
    dpr = Math.min(window.devicePixelRatio || 1, 3)
    const pw = Math.round(w * dpr)
    const ph = Math.round(h * dpr)
    if (canvas.width !== pw) canvas.width = pw
    if (canvas.height !== ph) canvas.height = ph
    scale = Math.min(w / W, h / H)
    ox = (w - W * scale) / 2
    oy = (h - H * scale) / 2
  }
  resize()
  let ro: ResizeObserver | null = null
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => resize())
    ro.observe(canvas)
  }
  window.addEventListener('resize', resize)

  const sfx = makeSfx()
  const flush = (now: number, force = false) => {
    if (pending === null) return
    if (force || now - lastSentAt >= 100) {
      const v = pending
      pending = null
      if (v !== lastSent) {
        lastSent = v
        lastSentAt = now
        ctx.onScore(v)
      }
    }
  }

  const st: Stage = {
    g,
    W,
    H,
    ctx,
    rng: mulberry32(ctx.seed),
    reduced: !!ctx.reduced,
    sfx,
    over: false,
    clock: 0,
    score(n: number) {
      pending = Math.round(n)
    },
    end(finalScore: number, detail?: string, delayMs = 700) {
      if (st.over) return
      st.over = true
      const fs = Math.round(finalScore)
      pending = fs
      flush(performance.now(), true)
      endTimer = setTimeout(() => {
        endTimer = null
        if (stopped) return
        ctx.onEnd(fs, detail)
      }, delayMs)
    },
    shake(mag: number, dur = 0.25) {
      if (ctx.reduced) return
      shakeAmp = mag
      shakeDur = dur
      shakeT = dur
    },
    focus() {
      try {
        canvas.focus({ preventScroll: true })
      } catch {
        /* rien */
      }
    },
  }
  const impl = build(st)

  const toLogical = (e: { clientX: number; clientY: number }): Pt => {
    const r = canvas.getBoundingClientRect()
    const k = r.width > 0 && cw > 0 ? r.width / cw : 1
    const lx = (e.clientX - r.left) / k
    const ly = (e.clientY - r.top) / k
    return { x: (lx - ox) / scale, y: (ly - oy) / scale }
  }

  const setPaused = (v: boolean) => {
    if (v === paused) return
    paused = v
    if (v && impl.onPause) impl.onPause()
  }
  const onVis = () => {
    if (realtime && document.hidden && !st.over) setPaused(true)
  }
  document.addEventListener('visibilitychange', onVis)

  const onKey = (down: boolean) => (e: KeyboardEvent) => {
    if (stopped) return
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (isEditable(e.target)) return
    if (paused) {
      if (down && e.key !== 'Tab') {
        paused = false
        e.preventDefault()
      }
      return
    }
    if (impl.key && impl.key(e, down)) e.preventDefault()
  }
  const kd = onKey(true)
  const ku = onKey(false)
  window.addEventListener('keydown', kd)
  window.addEventListener('keyup', ku)

  const pdown = (e: PointerEvent) => {
    if (stopped) return
    st.focus()
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch {
      /* rien */
    }
    if (paused) {
      paused = false
      return
    }
    if (impl.pointer) impl.pointer('down', toLogical(e), e)
  }
  const pmove = (e: PointerEvent) => {
    if (stopped || paused) return
    if (impl.pointer) impl.pointer('move', toLogical(e), e)
  }
  const pup = (e: PointerEvent) => {
    if (stopped || paused) return
    try {
      canvas.releasePointerCapture(e.pointerId)
    } catch {
      /* rien */
    }
    if (impl.pointer) impl.pointer('up', toLogical(e), e)
  }
  const noMenu = (e: Event) => e.preventDefault()
  canvas.addEventListener('pointerdown', pdown)
  canvas.addEventListener('pointermove', pmove)
  canvas.addEventListener('pointerup', pup)
  canvas.addEventListener('pointercancel', pup)
  canvas.addEventListener('contextmenu', noMenu)

  let last = 0
  const frame = (t: number) => {
    if (stopped) return
    raf = requestAnimationFrame(frame)
    let dt = last ? (t - last) / 1000 : 0.016
    last = t
    if (dt > 0.05) dt = 0.05
    if (dt < 0) dt = 0
    if (!paused) {
      st.clock += dt
      if (impl.update) impl.update(dt)
      if (shakeT > 0) shakeT = Math.max(0, shakeT - dt)
    }
    flush(performance.now())
    // rendu
    if (cw < 2) resize()
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.fillStyle = C.bg
    g.fillRect(0, 0, canvas.width, canvas.height)
    const s = scale * dpr
    g.setTransform(s, 0, 0, s, ox * dpr, oy * dpr)
    g.save()
    g.beginPath()
    g.rect(0, 0, W, H)
    g.clip()
    if (shakeT > 0 && shakeDur > 0) {
      const k = shakeT / shakeDur
      g.translate((Math.random() - 0.5) * shakeAmp * k * 2, (Math.random() - 0.5) * shakeAmp * k * 2)
    }
    impl.draw(g)
    g.restore()
    if (paused) {
      g.save()
      g.beginPath()
      g.rect(0, 0, W, H)
      g.clip()
      g.fillStyle = 'rgba(10,12,16,0.82)'
      g.fillRect(0, 0, W, H)
      txt(g, 'Pause', W / 2, H / 2 - 16, 36, C.text)
      txt(g, 'Touche une touche ou appuie pour reprendre', W / 2, H / 2 + 24, 16, C.dim, 'center', 600)
      g.restore()
    }
  }
  raf = requestAnimationFrame(frame)
  st.focus()

  return {
    stop() {
      if (stopped) return
      stopped = true
      cancelAnimationFrame(raf)
      if (endTimer) clearTimeout(endTimer)
      endTimer = null
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', onVis)
      canvas.removeEventListener('pointerdown', pdown)
      canvas.removeEventListener('pointermove', pmove)
      canvas.removeEventListener('pointerup', pup)
      canvas.removeEventListener('pointercancel', pup)
      canvas.removeEventListener('contextmenu', noMenu)
      if (ro) ro.disconnect()
      try {
        if (impl.dispose) impl.dispose()
      } catch {
        /* rien */
      }
      sfx.close()
      cs.aspectRatio = prev.aspect
      cs.touchAction = prev.touch
      cs.outline = prev.outline
      cs.userSelect = prev.sel
      cs.maxHeight = prev.maxH
      cs.display = prev.display
      if (prev.tab === null) canvas.removeAttribute('tabindex')
    },
  }
}

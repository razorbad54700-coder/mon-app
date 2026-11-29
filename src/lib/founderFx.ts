// Effets de l'arrivée du FONDATEUR : un petit « moteur » canvas (éclairs, implosion d'énergie,
// onde de choc, explosion d'étincelles, braises) + tremblement de l'écran. Aucune dépendance.

export type FxOptions = {
  /** Instant de l'impact, en secondes après le début */
  impactAt: number
  /** Durée totale, en secondes */
  duration: number
  /** Élément « scène » qu'on fait trembler */
  shakeEl?: HTMLElement | null
  /** Élément (couronne) autour duquel tout se passe */
  anchorEl?: HTMLElement | null
  /** Éclair blanc plein écran (facultatif) */
  flashEl?: HTMLElement | null
}

type P = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; hue: number; light: number; kind: 'implode' | 'burst' | 'ember' | 'dust'; px: number; py: number; sway?: number }
type Bolt = { pts: [number, number][]; life: number; max: number; width: number; hue: number }
type Ring = { t0: number; speed: number; width: number }

const rand = (a: number, b: number) => a + Math.random() * (b - a)

function bolt(x1: number, y1: number, x2: number, y2: number, spread: number): [number, number][] {
  // déplacement du point milieu, récursif → un éclair bien déchiqueté
  let pts: [number, number][] = [[x1, y1], [x2, y2]]
  let off = spread
  for (let i = 0; i < 6; i++) {
    const next: [number, number][] = []
    for (let j = 0; j < pts.length - 1; j++) {
      const [ax, ay] = pts[j]
      const [bx, by] = pts[j + 1]
      const mx = (ax + bx) / 2
      const my = (ay + by) / 2
      const dx = bx - ax
      const dy = by - ay
      const len = Math.hypot(dx, dy) || 1
      const n = rand(-off, off)
      next.push([ax, ay], [mx + (-dy / len) * n, my + (dx / len) * n])
    }
    next.push(pts[pts.length - 1])
    pts = next
    off *= 0.55
  }
  return pts
}

// Petite « boule lumineuse » pré-dessinée : bien plus rapide que shadowBlur
function glowSprite(rgb: string): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grd.addColorStop(0, 'rgba(255,255,255,1)')
  grd.addColorStop(0.2, `rgba(${rgb},.75)`)
  grd.addColorStop(0.55, `rgba(${rgb},.22)`)
  grd.addColorStop(1, `rgba(${rgb},0)`)
  g.fillStyle = grd
  g.fillRect(0, 0, 64, 64)
  return c
}

export function startFounderFx(canvas: HTMLCanvasElement, o: FxOptions): () => void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return () => undefined
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
  let W = 0
  let H = 0
  const resize = () => {
    W = window.innerWidth
    H = window.innerHeight
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    canvas.style.width = W + 'px'
    canvas.style.height = H + 'px'
  }
  resize()
  window.addEventListener('resize', resize)

  // Les petits écrans (téléphone) ont moins de particules
  const scale = Math.max(0.35, Math.min(1, (window.innerWidth * window.innerHeight) / (1280 * 720)))
  const sprite = glowSprite('255,190,60')
  const parts: P[] = []
  const bolts: Bolt[] = []
  const rings: Ring[] = []
  const t0 = performance.now()
  let last = t0
  let impacted = false
  let boltClock = 0
  let emberClock = 0
  let implodeClock = 0
  let raf = 0
  let stopped = false

  const center = () => {
    const r = o.anchorEl?.getBoundingClientRect()
    return r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: W / 2, y: H * 0.4 }
  }
  const diag = () => Math.hypot(W, H)

  function spawnBolt(toX: number, toY: number, big: boolean) {
    const fromX = big ? rand(W * 0.1, W * 0.9) : toX + rand(-W * 0.35, W * 0.35)
    const fromY = big ? -20 : toY + rand(-H * 0.45, -H * 0.15)
    const pts = bolt(fromX, fromY, toX + rand(-40, 40), toY + rand(-30, 30), diag() * 0.05)
    bolts.push({ pts, life: 0, max: rand(0.1, 0.22), width: big ? rand(2.5, 4.5) : rand(1.5, 2.5), hue: Math.random() < 0.55 ? 48 : 200 })
    // des branches
    for (let i = 0; i < (big ? 2 : 1); i++) {
      const k = Math.floor(rand(pts.length * 0.2, pts.length * 0.7))
      const [bx, by] = pts[k]
      bolts.push({ pts: bolt(bx, by, bx + rand(-220, 220), by + rand(60, 260), 60), life: 0, max: rand(0.08, 0.16), width: 1.2, hue: 50 })
    }
  }

  function impact(cx: number, cy: number) {
    impacted = true
    // l'énergie accumulée explose vers l'extérieur
    for (const p of parts) {
      if (p.kind !== 'implode') continue
      const dx = p.x - cx
      const dy = p.y - cy
      const d = Math.hypot(dx, dy) || 1
      const sp = rand(350, 1000)
      p.kind = 'burst'
      p.vx = (dx / d) * sp
      p.vy = (dy / d) * sp
      p.life = 0
      p.max = rand(0.7, 1.7)
    }
    rings.push({ t0: 0, speed: 1.9, width: 9 }, { t0: 0.09, speed: 1.4, width: 5 }, { t0: 0.2, speed: 1.0, width: 3 })
    const n = Math.round(300 * scale)
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const sp = rand(120, 1250) * (0.5 + 0.5 * Math.random())
      parts.push({ x: cx, y: cy, px: cx, py: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: rand(1.1, 2.6), size: rand(0.8, 3.6), hue: rand(36, 54), light: rand(58, 92), kind: 'burst' })
    }
    for (let i = 0; i < 4; i++) spawnBolt(cx, cy, true)
  }

  function frame(now: number) {
    if (stopped) return
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const t = (now - t0) / 1000
    const { x: cx, y: cy } = center()
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx!.clearRect(0, 0, W, H)
    ctx!.globalCompositeOperation = 'lighter'

    // ----- 1. Avant l'impact : l'énergie se concentre -----
    if (t < o.impactAt) {
      const k = t / o.impactAt // 0 → 1
      // halo qui grossit
      const R = (60 + k * k * 260) * (0.8 + scale * 0.2)
      const g = ctx!.createRadialGradient(cx, cy, 0, cx, cy, R)
      g.addColorStop(0, `rgba(255,236,150,${0.1 + k * 0.7})`)
      g.addColorStop(0.4, `rgba(255,170,0,${0.05 + k * 0.28})`)
      g.addColorStop(1, 'rgba(255,120,0,0)')
      ctx!.fillStyle = g
      ctx!.fillRect(cx - R, cy - R, R * 2, R * 2)
      // particules aspirées vers le centre
      implodeClock += (60 + 520 * k * k) * scale * dt
      while (implodeClock >= 1) {
        implodeClock -= 1
        const a = Math.random() * Math.PI * 2
        const r = rand(0.25, 0.62) * diag()
        const x = cx + Math.cos(a) * r
        const y = cy + Math.sin(a) * r
        parts.push({ x, y, px: x, py: y, vx: 0, vy: 0, life: 0, max: 5, size: rand(0.8, 2.2), hue: rand(40, 52), light: rand(65, 95), kind: 'implode' })
      }
      // éclairs de plus en plus fréquents
      boltClock -= dt
      if (boltClock <= 0 && t > 0.25) {
        spawnBolt(cx, cy, false)
        boltClock = rand(0.35, 0.8) * (1.1 - k)
      }
    } else if (!impacted) {
      impact(cx, cy)
    }

    // ----- 2. Après l'impact -----
    if (impacted) {
      const ti = t - o.impactAt
      // traînée de lumière horizontale (effet « objectif de cinéma »)
      if (ti < 1.6) {
        const e = Math.min(1, ti / 0.25)
        const a = Math.max(0, 1 - ti / 1.6) * 0.9
        const w = W * (0.15 + 0.95 * e)
        const gl = ctx!.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0)
        gl.addColorStop(0, 'rgba(255,210,80,0)')
        gl.addColorStop(0.5, `rgba(255,248,210,${a})`)
        gl.addColorStop(1, 'rgba(255,210,80,0)')
        ctx!.fillStyle = gl
        ctx!.fillRect(cx - w / 2, cy - 2.5 * (1 - ti / 2), w, 5 * (1 - ti / 2.4))
        const h = H * 0.5 * e
        const gv = ctx!.createLinearGradient(0, cy - h / 2, 0, cy + h / 2)
        gv.addColorStop(0, 'rgba(255,210,80,0)')
        gv.addColorStop(0.5, `rgba(255,240,190,${a * 0.6})`)
        gv.addColorStop(1, 'rgba(255,210,80,0)')
        ctx!.fillStyle = gv
        ctx!.fillRect(cx - 1.5, cy - h / 2, 3, h)
      }
      // ondes de choc
      for (const r of rings) {
        const rt = ti - r.t0
        if (rt < 0) continue
        const rad = Math.pow(rt, 0.8) * r.speed * diag() * 0.55
        const a = Math.max(0, 1 - rt / 1.5)
        if (a <= 0) continue
        ctx!.lineWidth = Math.max(1, r.width * a * 1.4)
        ctx!.strokeStyle = `rgba(255,214,90,${a * 0.9})`
        ctx!.beginPath()
        ctx!.arc(cx, cy, rad, 0, Math.PI * 2)
        ctx!.stroke()
        ctx!.lineWidth = ctx!.lineWidth * 3.2
        ctx!.strokeStyle = `rgba(255,150,0,${a * 0.18})`
        ctx!.stroke()
      }
      // quelques éclairs autour de la couronne
      boltClock -= dt
      if (boltClock <= 0 && t < o.duration - 1.2) {
        const a = Math.random() * Math.PI * 2
        const r1 = rand(60, 130)
        const r2 = rand(280, 520) * (0.6 + scale * 0.4)
        bolts.push({ pts: bolt(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, cx + Math.cos(a + rand(-0.4, 0.4)) * r2, cy + Math.sin(a + rand(-0.4, 0.4)) * r2, 40), life: 0, max: rand(0.08, 0.16), width: rand(1.2, 2.2), hue: Math.random() < 0.6 ? 48 : 190 })
        boltClock = rand(0.25, 0.6)
      }
      // braises qui montent
      if (t < o.duration - 0.9) {
        emberClock += dt * 130 * scale
        while (emberClock >= 1) {
          emberClock -= 1
          parts.push({ x: rand(0, W), y: H + 10, px: 0, py: 0, vx: rand(-20, 20), vy: -rand(50, 220), life: 0, max: rand(3, 6.5), size: rand(0.8, 3.4), hue: rand(28, 50), light: rand(55, 80), kind: 'ember', sway: rand(0, 6.28) })
        }
      }
    }

    // ----- éclairs -----
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i]
      b.life += dt
      if (b.life > b.max) { bolts.splice(i, 1); continue }
      const f = 1 - b.life / b.max
      const flick = Math.random() < 0.25 ? 0.4 : 1
      ctx!.lineJoin = 'round'
      ctx!.lineCap = 'round'
      const path = () => { ctx!.beginPath(); b.pts.forEach(([x, y], j) => (j ? ctx!.lineTo(x, y) : ctx!.moveTo(x, y))) }
      path(); ctx!.lineWidth = b.width * 9; ctx!.strokeStyle = `hsla(${b.hue},100%,60%,${0.1 * f * flick})`; ctx!.stroke()
      path(); ctx!.lineWidth = b.width * 3.2; ctx!.strokeStyle = `hsla(${b.hue},100%,70%,${0.35 * f * flick})`; ctx!.stroke()
      path(); ctx!.lineWidth = b.width; ctx!.strokeStyle = `rgba(255,255,255,${0.95 * f * flick})`; ctx!.stroke()
    }

    // ----- particules -----
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]
      p.life += dt
      p.px = p.x
      p.py = p.y
      if (p.kind === 'implode') {
        const dx = cx - p.x
        const dy = cy - p.y
        const d = Math.hypot(dx, dy) || 1
        const acc = 900 + 2600 * (1 - Math.min(1, d / (diag() * 0.5)))
        p.vx += (dx / d) * acc * dt
        p.vy += (dy / d) * acc * dt
        // un peu de rotation (tourbillon)
        p.vx += (-dy / d) * 380 * dt
        p.vy += (dx / d) * 380 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        if (d < 26 || p.life > p.max) { parts.splice(i, 1); continue }
        ctx!.lineWidth = p.size
        ctx!.strokeStyle = `hsla(${p.hue},100%,${p.light}%,${Math.min(1, p.life * 3) * 0.9})`
        ctx!.beginPath()
        ctx!.moveTo(p.px - p.vx * 0.02, p.py - p.vy * 0.02)
        ctx!.lineTo(p.x, p.y)
        ctx!.stroke()
        continue
      }
      if (p.kind === 'burst') {
        const drag = Math.exp(-1.9 * dt)
        p.vx *= drag
        p.vy = p.vy * drag + 150 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        const f = 1 - p.life / p.max
        if (f <= 0) { parts.splice(i, 1); continue }
        ctx!.lineWidth = p.size * f + 0.4
        ctx!.strokeStyle = `hsla(${p.hue},100%,${p.light}%,${f * 0.85})`
        ctx!.beginPath()
        ctx!.moveTo(p.px - p.vx * 0.012, p.py - p.vy * 0.012)
        ctx!.lineTo(p.x, p.y)
        ctx!.stroke()
        const s = p.size * 5 * f + 2
        ctx!.globalAlpha = f * 0.5
        ctx!.drawImage(sprite, p.x - s, p.y - s, s * 2, s * 2)
        ctx!.globalAlpha = 1
        continue
      }
      // braises
      p.x += (p.vx + Math.sin(p.life * 1.7 + (p.sway ?? 0)) * 26) * dt
      p.y += p.vy * dt
      const f = Math.min(1, p.life * 1.5) * Math.max(0, 1 - p.life / p.max)
      if (f <= 0 || p.y < -20) { parts.splice(i, 1); continue }
      const s = p.size * 6
      ctx!.globalAlpha = f * (0.6 + 0.4 * Math.sin(p.life * 9 + (p.sway ?? 0)))
      ctx!.fillStyle = `hsl(${p.hue},100%,${p.light}%)`
      ctx!.drawImage(sprite, p.x - s, p.y - s, s * 2, s * 2)
      ctx!.globalAlpha = 1
    }
    if (parts.length > 1800) parts.splice(0, parts.length - 1800)
    ctx!.globalCompositeOperation = 'source-over'

    // ----- tremblement d'écran + éclair blanc -----
    const el = o.shakeEl
    if (el) {
      let amp = 0
      if (!impacted) amp = 2.2 * Math.pow(Math.min(1, t / o.impactAt), 3)
      else {
        const ti = t - o.impactAt
        amp = ti < 1.4 ? 26 * Math.exp(-3.2 * ti) + 0.8 : 0
      }
      el.style.transform = amp > 0.05 ? `translate(${rand(-amp, amp).toFixed(1)}px, ${rand(-amp, amp).toFixed(1)}px) rotate(${rand(-amp, amp) * 0.04}deg)` : ''
    }
    if (o.flashEl) {
      const ti = t - o.impactAt
      o.flashEl.style.opacity = impacted && ti < 0.7 ? String(Math.max(0, 1 - ti / 0.7) ** 1.6) : '0'
    }
    if (t < o.duration) raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)

  return () => {
    stopped = true
    cancelAnimationFrame(raf)
    window.removeEventListener('resize', resize)
    if (o.shakeEl) o.shakeEl.style.transform = ''
  }
}

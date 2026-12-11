export type Difficulty = 'facile' | 'normal' | 'difficile'
export type SoloCtx = {
  canvas: HTMLCanvasElement
  seed: number
  difficulty: Difficulty
  reduced: boolean
  onScore: (n: number) => void
  onEnd: (finalScore: number, detail?: string) => void
}
export type SoloHandle = { stop: () => void }
export type SoloGame = {
  id: string; name: string; icon: string; desc: string; controls: string
  kind: '2d' | '3d'
  unit: string
  lowerIsBetter?: boolean
  maxScore: number
  start: (ctx: SoloCtx) => SoloHandle
}
// Petit générateur pseudo-aléatoire déterministe (même graine => même niveau pour tous les joueurs)
export function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
// Canvas à coordonnées logiques fixes, netteté Retina, lettrage automatique ; renvoie un nettoyeur.
export function fitCanvas(canvas: HTMLCanvasElement, W: number, H: number) {
  const ctx = canvas.getContext('2d')!
  const state = { scale: 1, ox: 0, oy: 0 }
  const resize = () => {
    const r = canvas.getBoundingClientRect()
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.max(10, Math.round(r.width * dpr))
    canvas.height = Math.max(10, Math.round(r.height * dpr))
    state.scale = Math.min(canvas.width / W, canvas.height / H)
    state.ox = (canvas.width - W * state.scale) / 2
    state.oy = (canvas.height - H * state.scale) / 2
  }
  resize()
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  const begin = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#0b0d12'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.setTransform(state.scale, 0, 0, state.scale, state.ox, state.oy)
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip()
  }
  // convertit un évènement pointeur en coordonnées logiques
  const toLogical = (e: { clientX: number; clientY: number }) => {
    const r = canvas.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * canvas.width, py = ((e.clientY - r.top) / r.height) * canvas.height
    return { x: (px - state.ox) / state.scale, y: (py - state.oy) / state.scale }
  }
  return { ctx, begin, toLogical, dispose: () => ro.disconnect() }
}

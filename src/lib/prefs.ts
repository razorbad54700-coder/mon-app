// Réglages personnels, gardés sur cet appareil (localStorage).
import { useEffect, useState } from 'react'

export type Prefs = {
  accent: string
  theme: 'cosmique' | 'oled' | 'night' | 'graphite' | 'contrast' | 'light' | 'custom' | 'neon' | 'forest' | 'rose'
  customBg: string // couleur de fond du thème personnalisé
  compact: boolean
  fontSize: number
  reduceMotion: boolean
  gameLight: boolean // mode léger : plus d'animations ni de flou, pour ne pas gêner un jeu
  messageSound: boolean
  uiSounds: boolean
  pausePreview: boolean
  notify: boolean
  micId: string
  camId: string
  noiseSuppression: boolean
  echoCancellation: boolean
  autoGainControl: boolean
  linkPreviews: boolean // aperçus de liens sous les messages
  noiseGate: boolean // porte de bruit : ne laisse passer que ta voix
  gateAuto: boolean // le seuil suit tout seul le bruit de fond de la pièce
  noiseStrong: boolean // anti-bruit renforcé (plus strict, coupe plus vite le fond sonore)
  gateThreshold: number // seuil d'ouverture en dB (-70 très sensible … -20 très strict)
  outputVolume: number // 0-100 : volume des autres personnes
  userVolumes: Record<string, number> // volume réglé personne par personne (0-100 %, 100 = normal)
  pushToTalk: boolean // appuyer pour parler (micro ouvert seulement quand la touche est enfoncée)
  pttKey: string // KeyboardEvent.code de la touche (ex. « KeyV »)
  clipBuffer: boolean // tampon de clip : garde les 30 dernières secondes du partage d'écran
  autoDnd: boolean // passe en « Ne pas déranger » quand un jeu est détecté
  overlay: boolean // overlay en jeu (appli PC) : qui parle, par-dessus le jeu
  overlayCorner: 'tl' | 'tr' | 'bl' | 'br'
  soundboardVolume: number // 0-100
  screenPreset: string
  screenAudio: boolean
}

export const SCREEN_PRESETS: Record<string, { label: string; width: number; height: number; fps: number; bitrate: number }> = {
  '720p30': { label: '720p — 30 images/s (léger)', width: 1280, height: 720, fps: 30, bitrate: 2_500_000 },
  '1080p60': { label: '1080p — 60 images/s', width: 1920, height: 1080, fps: 60, bitrate: 6_000_000 },
  '1080p120': { label: '1080p — 120 images/s (très gourmand)', width: 1920, height: 1080, fps: 120, bitrate: 12_000_000 },
  '1440p60': { label: '1440p — 60 images/s', width: 2560, height: 1440, fps: 60, bitrate: 10_000_000 },
}

export const defaults: Prefs = {
  accent: '#7c5cff',
  theme: 'oled',
  customBg: '#14213d',
  compact: false,
  fontSize: 16,
  reduceMotion: false,
  gameLight: false,
  messageSound: true,
  uiSounds: true,
  pausePreview: true,
  notify: true,
  micId: '',
  camId: '',
  noiseSuppression: true,
  echoCancellation: true,
  autoGainControl: false, // il remonte le volume du bruit de fond quand tu te tais
  linkPreviews: true,
  noiseGate: true,
  gateAuto: true,
  noiseStrong: false,
  gateThreshold: -48,
  outputVolume: 100,
  userVolumes: {},
  pushToTalk: false,
  pttKey: 'KeyV',
  clipBuffer: false,
  autoDnd: false,
  overlay: false,
  overlayCorner: 'tr',
  soundboardVolume: 70,
  screenPreset: '1080p60',
  screenAudio: false, // le son du PC contient la voix des autres : les autres s'entendraient en écho
}

const KEY = 'monapp.prefs'
let prefs: Prefs = load()
const listeners = new Set<() => void>()

function load(): Prefs {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>
    return { ...defaults, ...saved }
  } catch {
    return { ...defaults }
  }
}

export const getPrefs = () => prefs

// ---------- Thème personnalisé : on part d'UNE couleur de fond et on déduit tout le reste ----------
const VARS = ['--bg', '--panel', '--panel2', '--rail', '--hover', '--line', '--muted', '--text', '--text2', '--surface-1', '--surface-2', '--surface-3', '--glass-panel', '--glass-float', '--stroke', '--stroke-2', '--raise', '--raise-2']
const hexRgb = (h: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(h.trim())
  const n = m ? parseInt(m[1], 16) : 0x14213d
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as [number, number, number]
const css = (c: [number, number, number], alpha = 1) => (alpha === 1 ? `rgb(${c[0]}, ${c[1]}, ${c[2]})` : `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})`)
const luma = (c: [number, number, number]) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255
export function customVars(hex: string): { vars: Record<string, string>; light: boolean } {
  const base = hexRgb(hex)
  const light = luma(base) > 0.55
  const K: [number, number, number] = [0, 0, 0]
  const W: [number, number, number] = [255, 255, 255]
  const toward = light ? W : K // les panneaux s'éloignent du fond dans le sens de la couleur
  const panel = light ? mix(base, K, 0.05) : mix(base, K, 0.35)
  const panel2 = light ? mix(base, K, 0.09) : mix(base, K, 0.5)
  const rail = light ? mix(base, K, 0.13) : mix(base, K, 0.62)
  const ink: [number, number, number] = light ? [23, 28, 38] : [242, 243, 245]
  return {
    light,
    vars: {
      '--bg': css(base), '--panel': css(panel), '--panel2': css(panel2), '--rail': css(rail),
      '--hover': css(light ? mix(base, K, 0.08) : mix(base, W, 0.09)),
      '--line': css(light ? mix(base, K, 0.16) : mix(base, W, 0.16)),
      '--muted': css(light ? mix(ink, W, 0.4) : mix(ink, base, 0.38)),
      '--text': css(ink), '--text2': css(mix(ink, base, 0.1)),
      '--surface-1': css(panel), '--surface-2': css(panel2), '--surface-3': css(rail),
      '--glass-panel': css(panel, 0.82), '--glass-float': css(light ? mix(base, W, 0.6) : mix(base, K, 0.2), 0.9),
      '--stroke': css(toward === W ? K : W, 0.1), '--stroke-2': css(toward === W ? K : W, 0.16),
      '--raise': css(toward === W ? K : W, 0.05), '--raise-2': css(toward === W ? K : W, 0.1),
    },
  }
}
function applyCustomTheme(root: HTMLElement) {
  for (const v of VARS) root.style.removeProperty(v)
  let light = prefs.theme === 'light'
  if (prefs.theme === 'custom') {
    const c = customVars(prefs.customBg)
    light = c.light
    for (const [k, v] of Object.entries(c.vars)) root.style.setProperty(k, v)
    root.style.setProperty('color-scheme', light ? 'light' : 'dark')
  } else root.style.removeProperty('color-scheme')
  root.dataset.light = String(light)
}

export function applyPrefs() {
  const root = document.documentElement
  root.style.setProperty('--accent', prefs.accent)
  root.style.fontSize = prefs.fontSize + 'px'
  root.dataset.compact = String(prefs.compact)
  root.dataset.theme = prefs.theme
  applyCustomTheme(root)
  root.dataset.motion = prefs.reduceMotion ? 'reduced' : 'full'
  root.dataset.gamelight = String(prefs.gameLight)
}

export function setPrefs(patch: Partial<Prefs>) {
  prefs = { ...prefs, ...patch }
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    /* stockage indisponible */
  }
  applyPrefs()
  listeners.forEach((l) => l())
}

export function usePrefs(): Prefs {
  const [p, setP] = useState(prefs)
  useEffect(() => {
    const l = () => setP(prefs)
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  }, [])
  return p
}

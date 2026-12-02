// Réglages personnels, gardés sur cet appareil (localStorage).
import { useEffect, useState } from 'react'

export type Prefs = {
  accent: string
  theme: 'oled' | 'night' | 'graphite' | 'contrast'
  compact: boolean
  fontSize: number
  reduceMotion: boolean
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
  compact: false,
  fontSize: 16,
  reduceMotion: false,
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
    return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return { ...defaults }
  }
}

export const getPrefs = () => prefs

export function applyPrefs() {
  const root = document.documentElement
  root.style.setProperty('--accent', prefs.accent)
  root.style.fontSize = prefs.fontSize + 'px'
  root.dataset.compact = String(prefs.compact)
  root.dataset.theme = prefs.theme
  root.dataset.motion = prefs.reduceMotion ? 'reduced' : 'full'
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

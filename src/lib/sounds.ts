// Petits sons : sons intégrés (synthétisés, aucun fichier) + lecture des sons du serveur.
import { getPrefs } from './prefs'

let ctx: AudioContext | null = null
const audio = () => (ctx ??= new AudioContext())

type Note = { f: number; t: number; d: number; type?: OscillatorType; g?: number; to?: number }
function tones(notes: Note[], volume: number) {
  try {
    const c = audio()
    void c.resume()
    const now = c.currentTime
    for (const n of notes) {
      const o = c.createOscillator()
      const g = c.createGain()
      o.type = n.type ?? 'sine'
      o.frequency.setValueAtTime(n.f, now + n.t)
      if (n.to) o.frequency.exponentialRampToValueAtTime(n.to, now + n.t + n.d)
      const peak = (n.g ?? 0.4) * volume
      g.gain.setValueAtTime(0, now + n.t)
      g.gain.linearRampToValueAtTime(peak, now + n.t + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d)
      o.connect(g).connect(c.destination)
      o.start(now + n.t)
      o.stop(now + n.t + n.d + 0.05)
    }
  } catch {
    /* pas de son possible */
  }
}

export const BUILTIN: { id: string; name: string; emoji: string }[] = [
  { id: 'builtin:ding', name: 'Ding', emoji: '🔔' },
  { id: 'builtin:buzzer', name: 'Buzzer', emoji: '❌' },
  { id: 'builtin:pouet', name: 'Pouet', emoji: '📯' },
  { id: 'builtin:tada', name: 'Tada', emoji: '🎉' },
]

const BUILTIN_NOTES: Record<string, Note[]> = {
  'builtin:ding': [{ f: 1318, t: 0, d: 0.6 }],
  'builtin:buzzer': [{ f: 120, t: 0, d: 0.5, type: 'sawtooth', g: 0.3 }, { f: 110, t: 0, d: 0.5, type: 'square', g: 0.2 }],
  'builtin:pouet': [{ f: 220, t: 0, d: 0.12, type: 'square', g: 0.25 }, { f: 330, t: 0.12, d: 0.3, type: 'square', g: 0.25 }],
  'builtin:tada': [
    { f: 523, t: 0, d: 0.18 }, { f: 659, t: 0.12, d: 0.18 }, { f: 784, t: 0.24, d: 0.18 },
    { f: 1046, t: 0.36, d: 0.7 }, { f: 784, t: 0.36, d: 0.7, g: 0.25 },
  ],
}

export function playBuiltin(id: string, volume = getPrefs().soundboardVolume / 100) {
  if (BUILTIN_NOTES[id]) tones(BUILTIN_NOTES[id], volume)
}

export function playUrl(url: string, volume = getPrefs().soundboardVolume / 100) {
  const a = new Audio(url)
  a.volume = Math.max(0, Math.min(1, volume))
  void a.play().catch(() => {})
}

// Petit « plop » quand un message arrive dans un autre salon
export function playMessageSound() {
  if (getPrefs().messageSound) tones([{ f: 880, t: 0, d: 0.12, g: 0.15 }, { f: 1175, t: 0.08, d: 0.18, g: 0.15 }], 1)
}

// ===== Sons de l'interface (micro, sourdine, partage d'écran, entrées/sorties du vocal) =====
// Synthétisés ici : aucun fichier, et leur ambiance rappelle les applis de chat vocal.
export type UiSound = 'mute' | 'unmute' | 'deafen' | 'undeafen' | 'streamStart' | 'streamStop' | 'join' | 'leave' | 'userJoin' | 'userLeave' | 'invite' | 'founder'
const UI: Record<UiSound, Note[]> = {
  mute: [{ f: 640, to: 430, t: 0, d: 0.11, g: 0.5 }, { f: 430, to: 300, t: 0.07, d: 0.13, g: 0.4 }],
  unmute: [{ f: 430, to: 640, t: 0, d: 0.11, g: 0.5 }, { f: 640, to: 900, t: 0.07, d: 0.14, g: 0.4 }],
  deafen: [{ f: 520, to: 360, t: 0, d: 0.12, g: 0.5 }, { f: 400, to: 260, t: 0.1, d: 0.12, g: 0.45 }, { f: 300, to: 190, t: 0.2, d: 0.18, g: 0.4 }],
  undeafen: [{ f: 260, to: 400, t: 0, d: 0.12, g: 0.45 }, { f: 360, to: 520, t: 0.1, d: 0.12, g: 0.45 }, { f: 520, to: 780, t: 0.2, d: 0.18, g: 0.5 }],
  streamStart: [{ f: 330, to: 990, t: 0, d: 0.28, g: 0.35, type: 'triangle' }, { f: 1320, t: 0.24, d: 0.3, g: 0.3 }, { f: 1760, t: 0.3, d: 0.35, g: 0.18 }],
  streamStop: [{ f: 990, to: 330, t: 0, d: 0.3, g: 0.35, type: 'triangle' }, { f: 440, to: 220, t: 0.22, d: 0.28, g: 0.25 }],
  join: [{ f: 523, t: 0, d: 0.16, g: 0.4 }, { f: 659, t: 0.1, d: 0.16, g: 0.4 }, { f: 784, t: 0.2, d: 0.3, g: 0.45 }],
  leave: [{ f: 784, t: 0, d: 0.16, g: 0.4 }, { f: 659, t: 0.1, d: 0.16, g: 0.4 }, { f: 440, t: 0.2, d: 0.3, g: 0.4 }],
  userJoin: [{ f: 600, to: 760, t: 0, d: 0.12, g: 0.35 }, { f: 900, t: 0.09, d: 0.16, g: 0.3 }],
  userLeave: [{ f: 760, to: 520, t: 0, d: 0.12, g: 0.3 }, { f: 420, t: 0.09, d: 0.18, g: 0.25 }],
  invite: [{ f: 1046, t: 0, d: 0.5, g: 0.35 }, { f: 1318, t: 0.12, d: 0.5, g: 0.3 }, { f: 1568, t: 0.24, d: 0.7, g: 0.25 }],
  founder: [{ f: 98, to: 49, t: 0, d: 1.4, g: 0.9, type: 'sine' }],
}
export function playUi(name: UiSound) {
  const p = getPrefs()
  if (p.uiSounds === false) return
  tones(UI[name], Math.max(0.05, p.outputVolume / 100) * 0.8)
}

// Sonnerie d'appel privé : boucle tant qu'on ne l'arrête pas (entrante = mélodie, sortante = bip espacé)
let ringTimer: ReturnType<typeof setInterval> | null = null
export function startRing(kind: 'in' | 'out') {
  stopRing()
  const once = () => {
    const vol = Math.max(0.05, getPrefs().outputVolume / 100) * 0.7
    if (kind === 'in') tones([{ f: 659, t: 0, d: 0.16 }, { f: 880, t: 0.18, d: 0.16 }, { f: 659, t: 0.5, d: 0.16 }, { f: 880, t: 0.68, d: 0.22 }], vol)
    else tones([{ f: 440, t: 0, d: 0.4, g: 0.25 }, { f: 480, t: 0, d: 0.4, g: 0.25 }], vol)
  }
  once()
  ringTimer = setInterval(once, kind === 'in' ? 2200 : 3000)
}
export function stopRing() {
  if (ringTimer) clearInterval(ringTimer)
  ringTimer = null
}

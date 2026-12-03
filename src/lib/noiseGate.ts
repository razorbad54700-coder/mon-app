// Porte de bruit : coupe le micro quand tu ne parles pas, pour qu'on n'entende pas le fond sonore
// (clavier, ventilateur, télé, autres personnes dans la pièce…). Réglable via un seuil en décibels.
// Chaîne : micro → filtre graves (coupe les rumeurs < 90 Hz) → délai de 30 ms → porte → flux envoyé.
// La mesure du niveau se fait AVANT le délai : la porte s'ouvre donc 30 ms avant l'arrivée de la voix (début de mot préservé).

export type Gate = {
  track: MediaStreamTrack
  /** Vrai dès que le moteur audio tourne vraiment (sinon la porte enverrait du silence). */
  ready: Promise<boolean>
  /** Arrête la porte ; keepRaw = true garde le micro brut ouvert (pour continuer sans porte). */
  stop: (keepRaw?: boolean) => void
}

const HOLD_MS = 350 // la porte reste ouverte un peu après la dernière voix (évite de couper les fins de mots)
const TICK_MS = 15

export function rmsDb(buf: Float32Array): number {
  let sum = 0
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
  const rms = Math.sqrt(sum / buf.length)
  return rms > 0 ? 20 * Math.log10(rms) : -100
}

// Métronome qui ne ralentit pas quand la fenêtre est en arrière-plan (un setInterval y est limité à 1 fois par seconde,
// ce qui hacherait la voix pendant qu'on joue). Un Worker n'est pas limité ; si c'est impossible, setInterval en secours.
function startTicker(fn: () => void): () => void {
  try {
    const url = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${TICK_MS})`], { type: 'text/javascript' }))
    const w = new Worker(url)
    w.onmessage = fn
    return () => { w.terminate(); URL.revokeObjectURL(url) }
  } catch {
    const iv = setInterval(fn, TICK_MS)
    return () => clearInterval(iv)
  }
}

export function createNoiseGate(raw: MediaStreamTrack, getThreshold: () => number): Gate | null {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new AC({ latencyHint: 'interactive' })
    const src = ctx.createMediaStreamSource(new MediaStream([raw]))
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 90
    const an = ctx.createAnalyser()
    an.fftSize = 1024
    const delay = ctx.createDelay(0.1)
    delay.delayTime.value = 0.03
    const gain = ctx.createGain()
    gain.gain.value = 0
    const dest = ctx.createMediaStreamDestination()
    src.connect(hp)
    hp.connect(an)
    hp.connect(delay)
    delay.connect(gain)
    gain.connect(dest)

    // Un moteur audio « suspendu » (politique de lecture automatique) envoie du SILENCE : on le relance sans cesse
    // (au démarrage, à chaque changement d'état, au premier clic ou à la première touche).
    const wake = () => { if (ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume().catch(() => undefined) }
    const gestures = ['pointerdown', 'keydown', 'touchstart'] as const
    gestures.forEach((g) => window.addEventListener(g, wake, true))
    ctx.onstatechange = wake
    wake()
    const ready = new Promise<boolean>((resolve) => {
      if (ctx.state === 'running') return resolve(true)
      const t = setTimeout(() => resolve(ctx.state === 'running'), 1200)
      const prev = ctx.onstatechange
      ctx.onstatechange = (e) => {
        ;(prev as ((e: Event) => void) | null)?.call(ctx, e)
        if (ctx.state === 'running') { clearTimeout(t); resolve(true) }
      }
    })

    const buf = new Float32Array(an.fftSize)
    let open = false
    let lastVoice = 0
    const tick = () => {
      an.getFloatTimeDomainData(buf)
      const now = performance.now()
      if (rmsDb(buf) > getThreshold()) lastVoice = now
      const shouldOpen = now - lastVoice < HOLD_MS
      if (shouldOpen !== open) {
        open = shouldOpen
        gain.gain.setTargetAtTime(open ? 1 : 0, ctx.currentTime, open ? 0.008 : 0.06)
      }
    }
    const stopTicker = startTicker(tick)
    const out = dest.stream.getAudioTracks()[0]
    return {
      track: out,
      ready,
      stop: (keepRaw = false) => {
        stopTicker()
        gestures.forEach((g) => window.removeEventListener(g, wake, true))
        ctx.onstatechange = null
        out.stop()
        if (!keepRaw) raw.stop() // coupe vraiment le micro (voyant du micro éteint)
        void ctx.close().catch(() => undefined)
      },
    }
  } catch {
    return null // pas de WebAudio : on garde le micro brut
  }
}

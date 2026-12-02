// Porte de bruit : coupe le micro quand tu ne parles pas, pour qu'on n'entende pas le fond sonore
// (clavier, ventilateur, télé, autres personnes dans la pièce…). Réglable via un seuil en décibels.
// Chaîne : micro → filtre graves (coupe les rumeurs < 90 Hz) → délai de 30 ms → porte → flux envoyé.
// La mesure du niveau se fait AVANT le délai : la porte s'ouvre donc 30 ms avant l'arrivée de la voix (début de mot préservé).

export type Gate = { track: MediaStreamTrack; stop: () => void }

const HOLD_MS = 350 // la porte reste ouverte un peu après la dernière voix (évite de couper les fins de mots)

export function rmsDb(buf: Float32Array): number {
  let sum = 0
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
  const rms = Math.sqrt(sum / buf.length)
  return rms > 0 ? 20 * Math.log10(rms) : -100
}

export function createNoiseGate(raw: MediaStreamTrack, getThreshold: () => number): Gate | null {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new AC({ latencyHint: 'interactive' })
    void ctx.resume()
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
    const iv = setInterval(tick, 15)
    const out = dest.stream.getAudioTracks()[0]
    return {
      track: out,
      stop: () => {
        clearInterval(iv)
        out.stop()
        raw.stop() // coupe vraiment le micro (voyant du micro éteint)
        void ctx.close().catch(() => undefined)
      },
    }
  } catch {
    return null // pas de WebAudio : on garde le micro brut
  }
}

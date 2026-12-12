// Porte de bruit : coupe le micro quand tu ne parles pas, pour qu'on n'entende pas le fond sonore
// (clavier, ventilateur, télé, autres personnes dans la pièce…). Réglable via un seuil en décibels.
// Chaîne : micro → filtre graves (coupe les rumeurs < 90 Hz) → délai de 45 ms → porte → compresseur doux → flux envoyé.
// La mesure du niveau se fait AVANT le délai : la porte s'ouvre donc avant l'arrivée de la voix (début de mot préservé).
// v0.17 : la mesure ne regarde que la bande de la voix (≈150–4000 Hz), la porte ne s'ouvre qu'après 3 mesures de suite
// (un clic de clavier ou de souris est trop court), et en mode « auto » le seuil suit le bruit de fond de la pièce.

export type Gate = {
  track: MediaStreamTrack
  /** Vrai dès que le moteur audio tourne vraiment (sinon la porte enverrait du silence). */
  ready: Promise<boolean>
  /** Arrête la porte ; keepRaw = true garde le micro brut ouvert (pour continuer sans porte). */
  stop: (keepRaw?: boolean) => void
}

export type GateOpts = { threshold: number; auto: boolean; strong: boolean }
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

export function createNoiseGate(raw: MediaStreamTrack, getOpts: () => GateOpts): Gate | null {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new AC({ latencyHint: 'interactive' })
    const src = ctx.createMediaStreamSource(new MediaStream([raw]))
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 90
    // bande de la voix pour la mesure (la voix elle-même n'est pas filtrée)
    const bpHi = ctx.createBiquadFilter()
    bpHi.type = 'highpass'
    bpHi.frequency.value = 150
    const bpLo = ctx.createBiquadFilter()
    bpLo.type = 'lowpass'
    bpLo.frequency.value = 4000
    const an = ctx.createAnalyser()
    an.fftSize = 512 // fenêtre courte (≈11 ms) : un clic de souris ou de clavier ne dure pas assez pour passer
    const delay = ctx.createDelay(0.1)
    delay.delayTime.value = 0.045
    const comp = ctx.createDynamicsCompressor() // égalise un peu le volume (chuchotement / cri)
    comp.threshold.value = -26
    comp.knee.value = 24
    comp.ratio.value = 3
    comp.attack.value = 0.005
    comp.release.value = 0.25
    const gain = ctx.createGain()
    gain.gain.value = 0
    const dest = ctx.createMediaStreamDestination()
    src.connect(hp)
    hp.connect(bpHi)
    bpHi.connect(bpLo)
    bpLo.connect(an)
    hp.connect(delay)
    delay.connect(gain)
    gain.connect(comp)
    comp.connect(dest)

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
    let above = 0 // nombre de mesures de suite au-dessus du seuil
    let aboveSince = 0
    // bruit de fond estimé (mode auto) : on garde ~8 s de niveaux et on prend un bas percentile
    const hist: number[] = []
    let floor = -70
    let tickN = 0
    const tick = () => {
      an.getFloatTimeDomainData(buf)
      const now = performance.now()
      const lvl = rmsDb(buf)
      const o = getOpts()
      let thr = o.threshold
      if (o.auto) {
        hist.push(lvl)
        if (hist.length > 520) hist.shift()
        if (++tickN % 20 === 0 && hist.length > 40) {
          const sorted = [...hist].sort((x, y) => x - y)
          floor = sorted[Math.floor(sorted.length * 0.2)]
        }
        // marge au-dessus du bruit de fond ; jamais plus sensible que -68 dB ni plus strict que -28 dB
        thr = Math.min(-28, Math.max(-68, floor + (o.strong ? 14 : 9)))
      } else if (o.strong) thr += 3
      const closeThr = thr - 4 // hystérésis : une fois ouverte, la porte reste ouverte un peu plus bas
      if (lvl > (open ? closeThr : thr)) {
        if (!above) aboveSince = now
        above++
        // il faut un son continu d'au moins 40 ms pour ouvrir (un clic dure moins de 25 ms)
        if (open || (above >= 2 && now - aboveSince >= 40)) lastVoice = now
      } else above = 0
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

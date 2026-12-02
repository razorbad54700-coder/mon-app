// Enregistrement d'un message vocal (MediaRecorder) + petite forme d'onde (chiffres 0-9) pour l'affichage.
import { getPrefs } from './prefs'

export type Recording = { blob: Blob; wave: string; dur: number }
export type Recorder = { stop: () => Promise<Recording>; cancel: () => void; level: () => number }

const MAX_SECONDS = 120

const pickType = () => {
  for (const t of ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']) if (MediaRecorder.isTypeSupported(t)) return t
  return ''
}

async function waveOf(blob: Blob): Promise<string> {
  try {
    const ctx = new AudioContext()
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer())
    void ctx.close().catch(() => undefined)
    const data = buf.getChannelData(0)
    const N = 40
    const step = Math.max(1, Math.floor(data.length / N))
    const peaks: number[] = []
    for (let i = 0; i < N; i++) {
      let max = 0
      for (let j = i * step; j < Math.min(data.length, (i + 1) * step); j += 8) max = Math.max(max, Math.abs(data[j]))
      peaks.push(max)
    }
    const top = Math.max(0.05, ...peaks)
    return peaks.map((p) => String(Math.min(9, Math.round((p / top) * 9)))).join('')
  } catch {
    return '5'.repeat(40)
  }
}

export async function startRecording(onAutoStop?: () => void): Promise<Recorder> {
  const pr = getPrefs()
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: pr.echoCancellation, noiseSuppression: pr.noiseSuppression, autoGainControl: pr.autoGainControl, ...(pr.micId ? { deviceId: { ideal: pr.micId } } : {}) },
  })
  const type = pickType()
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
  const chunks: Blob[] = []
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
  const t0 = Date.now()
  // niveau en direct (pour la petite barre)
  const ctx = new AudioContext()
  const an = ctx.createAnalyser()
  an.fftSize = 512
  ctx.createMediaStreamSource(stream).connect(an)
  const tmp = new Float32Array(an.fftSize)
  const level = () => {
    an.getFloatTimeDomainData(tmp)
    let s = 0
    for (let i = 0; i < tmp.length; i++) s += tmp[i] * tmp[i]
    return Math.min(1, Math.sqrt(s / tmp.length) * 6)
  }
  const cleanup = () => { stream.getTracks().forEach((t) => t.stop()); void ctx.close().catch(() => undefined) }
  const timer = window.setTimeout(() => { if (rec.state === 'recording') onAutoStop?.() }, MAX_SECONDS * 1000)
  rec.start(250)
  return {
    level,
    cancel: () => { window.clearTimeout(timer); rec.onstop = null; if (rec.state !== 'inactive') rec.stop(); cleanup() },
    stop: () => new Promise<Recording>((resolve, reject) => {
      window.clearTimeout(timer)
      rec.onstop = async () => {
        cleanup()
        const blob = new Blob(chunks, { type: rec.mimeType || type || 'audio/webm' })
        if (blob.size < 500) return reject(new Error('Enregistrement trop court.'))
        resolve({ blob, wave: await waveOf(blob), dur: (Date.now() - t0) / 1000 })
      }
      if (rec.state !== 'inactive') rec.stop()
      else rec.onstop?.(new Event('stop'))
    }),
  }
}

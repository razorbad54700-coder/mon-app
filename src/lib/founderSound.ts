// Bande-son de l'arrivée du FONDATEUR, entièrement synthétisée (aucun fichier audio) :
// montée tendue → impact (sub-basse + cymbale) → fanfare de cuivres → nappe de chœur → étincelles.

export function playFounderSound(impactAt = 1.5, volume = 0.8): () => void {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new AC()
    void ctx.resume()
    const T = ctx.currentTime + 0.05
    const I = T + impactAt

    // Bus principal + compresseur pour que ça claque sans saturer
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.ratio.value = 6
    const master = ctx.createGain()
    master.gain.value = Math.max(0.05, Math.min(1, volume)) * 0.9
    comp.connect(master).connect(ctx.destination)

    // Bruit blanc réutilisable
    const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
    const nd = noiseBuf.getChannelData(0)
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1
    const noise = () => {
      const s = ctx.createBufferSource()
      s.buffer = noiseBuf
      return s
    }

    // 1. Montée (riser) : bruit filtré qui s'ouvre + grondement
    {
      const n = noise()
      const f = ctx.createBiquadFilter()
      f.type = 'bandpass'
      f.Q.value = 2.5
      f.frequency.setValueAtTime(180, T)
      f.frequency.exponentialRampToValueAtTime(5200, I)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, T)
      g.gain.exponentialRampToValueAtTime(0.55, I - 0.03)
      g.gain.linearRampToValueAtTime(0.0001, I + 0.05)
      n.connect(f).connect(g).connect(comp)
      n.start(T)
      n.stop(I + 0.1)
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(55, T)
      o.frequency.exponentialRampToValueAtTime(220, I)
      const og = ctx.createGain()
      og.gain.setValueAtTime(0.0001, T)
      og.gain.exponentialRampToValueAtTime(0.16, I - 0.02)
      og.gain.linearRampToValueAtTime(0.0001, I + 0.04)
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(200, T)
      lp.frequency.exponentialRampToValueAtTime(2400, I)
      o.connect(lp).connect(og).connect(comp)
      o.start(T)
      o.stop(I + 0.1)
    }

    // 2. Impact : sub-basse qui s'effondre + « claque » de bruit + cymbale
    {
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.setValueAtTime(120, I)
      o.frequency.exponentialRampToValueAtTime(34, I + 0.9)
      const g = ctx.createGain()
      g.gain.setValueAtTime(1.0, I)
      g.gain.exponentialRampToValueAtTime(0.0001, I + 2.2)
      o.connect(g).connect(comp)
      o.start(I)
      o.stop(I + 2.3)

      const n = noise()
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(3000, I)
      lp.frequency.exponentialRampToValueAtTime(120, I + 0.5)
      const ng = ctx.createGain()
      ng.gain.setValueAtTime(0.9, I)
      ng.gain.exponentialRampToValueAtTime(0.0001, I + 0.6)
      n.connect(lp).connect(ng).connect(comp)
      n.start(I)
      n.stop(I + 0.7)

      const c = noise()
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = 6500
      const cg = ctx.createGain()
      cg.gain.setValueAtTime(0.35, I)
      cg.gain.exponentialRampToValueAtTime(0.0001, I + 2.4)
      c.connect(hp).connect(cg).connect(comp)
      c.start(I)
      c.stop(I + 2.5)
    }

    // 3. Fanfare de cuivres : 3 notes courtes puis une note tenue (sol majeur, héroïque)
    const brass = (freq: number, start: number, dur: number, vel = 0.2) => {
      for (const det of [-7, 0, 7]) {
        const o = ctx.createOscillator()
        o.type = 'sawtooth'
        o.frequency.value = freq
        o.detune.value = det
        const f = ctx.createBiquadFilter()
        f.type = 'lowpass'
        f.Q.value = 1.2
        f.frequency.setValueAtTime(500, start)
        f.frequency.exponentialRampToValueAtTime(3600, start + 0.07)
        f.frequency.exponentialRampToValueAtTime(1500, start + dur)
        const g = ctx.createGain()
        g.gain.setValueAtTime(0.0001, start)
        g.gain.exponentialRampToValueAtTime(vel / 3, start + 0.04)
        g.gain.setValueAtTime(vel / 3, start + Math.max(0.05, dur - 0.12))
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur)
        o.connect(f).connect(g).connect(comp)
        o.start(start)
        o.stop(start + dur + 0.05)
      }
    }
    const f0 = I + 0.05
    brass(392.0, f0, 0.2) // sol4
    brass(392.0, f0 + 0.22, 0.2)
    brass(493.88, f0 + 0.44, 0.22) // si4
    brass(587.33, f0 + 0.68, 1.9, 0.26) // ré5 tenu
    brass(783.99, f0 + 0.68, 1.9, 0.14) // sol5 (octave)
    brass(196.0, f0, 2.6, 0.22) // sol3 (base)
    brass(293.66, f0 + 0.68, 1.9, 0.14) // ré4

    // 4. Nappe « chœur » qui s'épanouit après l'impact
    for (const [freq, g0] of [[196, 0.1], [293.66, 0.08], [392, 0.08], [493.88, 0.06], [587.33, 0.05]] as const) {
      for (const type of ['sine', 'triangle'] as const) {
        const o = ctx.createOscillator()
        o.type = type
        o.frequency.value = freq
        const lfo = ctx.createOscillator()
        lfo.frequency.value = 5.2
        const lg = ctx.createGain()
        lg.gain.value = 3
        lfo.connect(lg).connect(o.detune)
        const g = ctx.createGain()
        g.gain.setValueAtTime(0.0001, I)
        g.gain.exponentialRampToValueAtTime(g0, I + 0.9)
        g.gain.setValueAtTime(g0, I + 2.3)
        g.gain.exponentialRampToValueAtTime(0.0001, I + 4.6)
        o.connect(g).connect(comp)
        o.start(I)
        lfo.start(I)
        o.stop(I + 4.7)
        lfo.stop(I + 4.7)
      }
    }

    // 5. Étincelles : petites cloches aiguës en arpège
    ;[1568, 2093, 2637, 3136, 2637, 3136, 4186].forEach((fr, i) => {
      const st = I + 1.1 + i * 0.12
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.value = fr
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, st)
      g.gain.exponentialRampToValueAtTime(0.09, st + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.9)
      o.connect(g).connect(comp)
      o.start(st)
      o.stop(st + 1)
    })

    const timer = setTimeout(() => void ctx.close().catch(() => undefined), (impactAt + 6) * 1000)
    return () => {
      clearTimeout(timer)
      try {
        master.gain.cancelScheduledValues(ctx.currentTime)
        master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08)
      } catch { /* ignoré */ }
      setTimeout(() => void ctx.close().catch(() => undefined), 400)
    }
  } catch {
    return () => undefined
  }
}

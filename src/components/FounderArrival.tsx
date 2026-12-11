import { useCallback, useEffect, useRef, useState } from 'react'
import { startFounderFx } from '../lib/founderFx'
import { startFounder3D, F3D_DURATION, F3D_IMPACT } from '../lib/founder3d'
import { playFounderSound } from '../lib/founderSound'
import { getPrefs } from '../lib/prefs'

const IMPACT = 1.5 // secondes avant l'impact
const TOTAL = 6.6 // durée totale

// Couronne dessinée en SVG (originale) : dégradé métal doré, bijoux, reflet qui balaie
function Crown() {
  const body = 'M22 112 L8 42 L58 80 L100 22 L142 80 L192 42 L178 112 Z'
  return (
    <svg className="fa-crown" viewBox="0 0 200 150" aria-hidden="true">
      <defs>
        <linearGradient id="faGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff6b8" />
          <stop offset=".35" stopColor="#ffd000" />
          <stop offset=".75" stopColor="#e08a00" />
          <stop offset="1" stopColor="#a35a00" />
        </linearGradient>
        <linearGradient id="faRuby" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff8a9a" /><stop offset="1" stopColor="#c4122f" /></linearGradient>
        <linearGradient id="faSap" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#9fdcff" /><stop offset="1" stopColor="#1769d6" /></linearGradient>
        <linearGradient id="faShine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".95" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <clipPath id="faClip"><path d={body} /><rect x="18" y="112" width="164" height="26" rx="7" /><circle cx="8" cy="38" r="10" /><circle cx="100" cy="17" r="11" /><circle cx="192" cy="38" r="10" /></clipPath>
      </defs>
      <ellipse cx="100" cy="144" rx="70" ry="5" fill="#000" opacity=".35" />
      <path d={body} fill="url(#faGold)" stroke="#8a5200" strokeWidth="2" strokeLinejoin="round" />
      <path d="M100 22 L58 80 L22 112 L100 112 Z" fill="#fff" opacity=".14" />
      <rect x="18" y="112" width="164" height="26" rx="7" fill="url(#faGold)" stroke="#8a5200" strokeWidth="2" />
      <rect x="22" y="115" width="156" height="5" rx="2.5" fill="#fff" opacity=".45" />
      {[[8, 38, 9], [100, 17, 10], [192, 38, 9]].map(([x, y, r]) => (
        <g key={x}><circle cx={x} cy={y} r={r} fill="url(#faGold)" stroke="#8a5200" strokeWidth="1.6" /><circle cx={x - r / 3} cy={y - r / 3} r={r / 3} fill="#fff" opacity=".8" /></g>
      ))}
      <circle cx="100" cy="125" r="9" fill="url(#faRuby)" stroke="#6b0014" strokeWidth="1.5" />
      <circle cx="97" cy="122" r="3" fill="#fff" opacity=".85" />
      {[52, 148].map((x) => (
        <g key={x}><circle cx={x} cy="125" r="6.5" fill="url(#faSap)" stroke="#0b3a82" strokeWidth="1.3" /><circle cx={x - 2} cy="123" r="2" fill="#fff" opacity=".85" /></g>
      ))}
      {[76, 124].map((x) => <circle key={x} cx={x} cy="125" r="3.2" fill="#fff6b8" stroke="#8a5200" strokeWidth="1" />)}
      <g clipPath="url(#faClip)"><g transform="skewX(-18)"><rect className="fa-shine" x="-70" y="0" width="46" height="150" fill="url(#faShine)" /></g></g>
    </svg>
  )
}

// Découpe en mots puis en lettres : chaque lettre a son délai d'apparition
function Letters({ text, start, step, cls }: { text: string; start: number; step: number; cls: string }) {
  let n = 0
  return (
    <>
      {text.split(' ').map((w, wi) => (
        <span key={wi} className="fa-word">
          {[...w].map((c, ci) => {
            const d = start + n++ * step
            return <span key={ci} className={cls} style={{ animationDelay: d + 's' }}>{c}</span>
          })}
        </span>
      ))}
    </>
  )
}

export default function FounderArrival({ server, who, welcome, onDone }: { server: string; who: string; welcome?: boolean; onDone: () => void }) {
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const crown = useRef<HTMLDivElement>(null)
  const flash = useRef<HTMLDivElement>(null)
  const canvas3d = useRef<HTMLCanvasElement>(null)
  const [leaving, setLeaving] = useState(false)
  const [is3d, setIs3d] = useState(false)
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  const reduced = typeof document !== 'undefined' && document.documentElement.dataset.motion === 'reduced'

  const close = useCallback(() => setLeaving(true), [])

  useEffect(() => {
    let stopSound: () => void = () => undefined
    let stopFx: () => void = () => undefined
    let total = reduced ? 3 : TOTAL
    let impact = IMPACT
    // Version 3D (WebGL) quand elle est disponible ; sinon on retombe sur la version 2D.
    let scene: ReturnType<typeof startFounder3D> = null
    if (!reduced && canvas3d.current) {
      const fl = flash.current
      scene = startFounder3D(canvas3d.current, (v) => { if (fl) { fl.style.transition = 'none'; fl.style.opacity = String(v); requestAnimationFrame(() => { fl.style.transition = 'opacity .9s ease-out'; fl.style.opacity = '0' }) } }, () => setLeaving(true))
      if (scene) { setIs3d(true); total = F3D_DURATION; impact = F3D_IMPACT }
    }
    try { if (getPrefs().uiSounds !== false) stopSound = playFounderSound(reduced ? 0.2 : impact, Math.max(0.2, getPrefs().outputVolume / 100)) } catch { /* ignoré */ }
    if (!reduced && !scene && canvas.current) {
      stopFx = startFounderFx(canvas.current, { impactAt: IMPACT, duration: TOTAL, shakeEl: stage.current, anchorEl: crown.current, flashEl: flash.current })
    }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') close() }
    window.addEventListener('keydown', key)
    const t = setTimeout(close, total * 1000)
    return () => { clearTimeout(t); window.removeEventListener('keydown', key); stopFx(); stopSound(); scene?.stop() }
  }, [close, reduced])

  useEffect(() => {
    if (!leaving) return
    const t = setTimeout(() => doneRef.current(), 380)
    return () => clearTimeout(t)
  }, [leaving])

  const title = welcome ? 'BIENVENUE FONDATEUR' : 'LE FONDATEUR ARRIVE'
  const t0 = (is3d ? F3D_IMPACT : IMPACT) + 0.12
  return (
    <div className={'founder-arrival' + (leaving ? ' leaving' : '') + (reduced ? ' calm' : '') + (is3d ? ' fa3d' : '')} onClick={close} role="alert" aria-label={title} style={{ ['--fa-impact' as string]: IMPACT + 's', ['--fa-total' as string]: TOTAL + 's' }}>
      <div className="fa-stage" ref={stage}>
        <div className="fa-bg" />
        <div className="fa-rays" /><div className="fa-rays r2" />
        <canvas className="fa-canvas" ref={canvas} />
        <canvas className="fa-gl" ref={canvas3d} />
        <div className="fa-center">
          <div className="fa-crownwrap" ref={crown}><Crown /></div>
          <div className="fa-kicker"><i />{welcome ? 'LE ROYAUME T’ATTEND' : 'MEMBRE FONDATEUR'}<i /></div>
          <div className="fa-title"><Letters text={title} start={t0} step={0.045} cls="fa-l" /></div>
          <div className="fa-name"><Letters text={who} start={t0 + 0.9} step={0.06} cls="fa-n" /></div>
          {server && !welcome && <div className="fa-sub">vient d’entrer dans « {server} »</div>}
          {welcome && <div className="fa-sub">Tous les salons, tous les pouvoirs. Profite.</div>}
        </div>
        <div className="fa-skip">Clique pour passer</div>
      </div>
      <div className="fa-flash" ref={flash} />
    </div>
  )
}

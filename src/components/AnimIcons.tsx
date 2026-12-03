import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from './Icon'

// Icônes animées de la barre utilisateur et des commandes vocales.
// Les survols sont gérés en CSS (voir anim.css) ; ici on ne s'occupe que de rejouer l'animation à chaque bascule.

/** Renvoie 'on' / 'off' pendant ~0,8 s après chaque changement de `value` (jamais au premier affichage). */
function useToggleFlash(value: boolean): { phase: 'on' | 'off' | null; n: number } {
  const prev = useRef(value)
  const [st, setSt] = useState<{ phase: 'on' | 'off' | null; n: number }>({ phase: null, n: 0 })
  useEffect(() => {
    if (prev.current === value) return
    prev.current = value
    setSt((s) => ({ phase: value ? 'on' : 'off', n: s.n + 1 }))
    const t = setTimeout(() => setSt((s) => ({ ...s, phase: null })), 800)
    return () => clearTimeout(t)
  }, [value])
  return st
}

/** Engrenage : au survol il tourne d'un demi-tour en grossissant (rebond), au clic il fait un tour complet avant d'ouvrir les réglages. */
export function GearButton({ size = 20, to = '/profile' }: { size?: number; to?: string }) {
  const nav = useNavigate()
  const [spin, setSpin] = useState(0)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <button
      className="iconbtn aico-btn"
      title="Paramètres utilisateur"
      aria-label="Paramètres utilisateur"
      onClick={() => {
        setSpin((n) => n + 1)
        clearTimeout(timer.current)
        timer.current = setTimeout(() => nav(to), 520) // le temps de voir le tour complet
      }}
    >
      <span key={spin} className={'aico-gear' + (spin ? ' spin' : '')}><Icon name="gear" size={size} /></span>
    </button>
  )
}

/** Casque : les écouteurs s'écartent au survol ; en sourdine ils se resserrent, une onde de particules part du casque et tout passe au rouge néon. */
export function HeadsetIcon({ deafened, size = 20 }: { deafened: boolean; size?: number }) {
  const { phase, n } = useToggleFlash(deafened)
  return (
    <span className={'aico-hs' + (deafened ? ' deaf' : '') + (phase ? ' flash-' + phase : '')} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path className="band" d="M4.5 15v-3a7.5 7.5 0 0 1 15 0v3" />
        <rect className="cup l" x="3" y="13.5" width="4.6" height="7" rx="2" fill="currentColor" />
        <rect className="cup r" x="16.4" y="13.5" width="4.6" height="7" rx="2" fill="currentColor" />
        <path className="slash" d="M4 4l16 16" />
      </svg>
      {phase === 'on' && (
        <span key={n} className="aico-burst">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <i key={i} style={{ ['--a' as string]: i * 45 + 'deg' }} />)}
        </span>
      )}
    </span>
  )
}

/** Micro : le pied oscille au survol ; en sourdine une croix rouge surgit au centre avec un effet élastique et les ondes sonores s'effacent. */
export function MicIcon({ muted, size = 20 }: { muted: boolean; size?: number }) {
  const { phase } = useToggleFlash(muted)
  return (
    <span className={'aico-mic' + (muted ? ' muted' : '') + (phase ? ' flash-' + phase : '')} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <g className="waves" strokeWidth="1.6">
          <path d="M6.3 4.4c-1.3 1.4-1.3 3.8 0 5.2" /><path d="M17.7 4.4c1.3 1.4 1.3 3.8 0 5.2" />
          <path d="M3.9 3.2c-2.2 2.4-2.2 6 0 8.4" /><path d="M20.1 3.2c2.2 2.4 2.2 6 0 8.4" />
        </g>
        <rect className="cap" x="9" y="2.5" width="6" height="11" rx="3" />
        <g className="stand">
          <path d="M5.8 11.5a6.2 6.2 0 0 0 12.4 0" /><path d="M12 17.7V21" /><path d="M9 21h6" />
        </g>
        <path className="cross" d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
      </svg>
    </span>
  )
}

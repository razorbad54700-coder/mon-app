import { useEffect, useState } from 'react'
import { APP_VERSION } from '../lib/api'

// « Quoi de neuf ? » : s'affiche une fois par version, puis plus.
const KEY = 'whatsnew:last'
// la fenêtre ne revient pas pour un simple correctif (0.20.0 -> 0.20.1)
const NEWS_ID = APP_VERSION.split('.').slice(0, 2).join('.')
const NEWS: { icon: string; title: string; text: string }[] = [
  { icon: '🔐', title: 'Sécurité renforcée', text: 'Essais de mot de passe répétés bloqués, faux fichiers refusés, liens plus sûrs, connexion temps réel protégée. Tout ça tourne dans le serveur : rien à faire.' },
  { icon: '🔑', title: 'Changer son mot de passe', text: 'Réglages > Sécurité : tu peux enfin changer ton mot de passe toi-même. Tes autres appareils sont alors déconnectés.' },
  { icon: '🩺', title: 'Santé du serveur (fondateur)', text: 'Mode Dieu > Aperçu : mémoire, disque, état de la sauvegarde GitHub, journal de tes actions, avec des alertes quand quelque chose ne va pas.' },
]

export default function WhatsNew({ blocked }: { blocked: boolean }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (blocked) return
    let last: string | null = null
    try { last = localStorage.getItem(KEY) } catch { /* stockage indisponible */ }
    if (last !== NEWS_ID) setOpen(true)
  }, [blocked])
  if (!open) return null
  const close = () => { try { localStorage.setItem(KEY, NEWS_ID) } catch { /* ignoré */ } setOpen(false) }
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal whatsnew" role="dialog" aria-label="Quoi de neuf ?">
        <h2 style={{ margin: '0 0 4px' }}>Quoi de neuf ?</h2>
        <p className="muted" style={{ margin: '0 0 14px' }}>MonApp {APP_VERSION}</p>
        <div className="wn-list">
          {NEWS.map((n) => (
            <div key={n.title} className="wn-item"><span className="wn-ic" aria-hidden="true">{n.icon}</span><div><b>{n.title}</b><div className="muted">{n.text}</div></div></div>
          ))}
        </div>
        <button className="full" style={{ marginTop: 16 }} autoFocus onClick={close}>C’est parti</button>
      </div>
    </div>
  )
}

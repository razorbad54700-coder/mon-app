import { useEffect, useState } from 'react'
import { APP_VERSION } from '../lib/api'

// « Quoi de neuf ? » : s'affiche une fois par version, puis plus.
const KEY = 'whatsnew:last'
const NEWS: { icon: string; title: string; text: string }[] = [
  { icon: '💬', title: 'Nouveau logo', text: 'Une bulle de discussion néon avec une onde sonore : messages et vocal. Il est sur l’onglet, l’appli PC, le téléphone et l’écran de connexion.' },
  { icon: '🎬', title: 'Écran de lancement animé', text: 'La bulle se dessine et l’onde monte à l’ouverture. Une seule fois par session, et jamais avec « réduire les animations ».' },
  { icon: '🌌', title: 'Nouveau thème « Cosmique »', text: 'Violet profond, rose et menthe, avec un ciel étoilé sur la connexion. À essayer dans Réglages > Apparence.' },
]

export default function WhatsNew({ blocked }: { blocked: boolean }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (blocked) return
    let last: string | null = null
    try { last = localStorage.getItem(KEY) } catch { /* stockage indisponible */ }
    if (last !== APP_VERSION) setOpen(true)
  }, [blocked])
  if (!open) return null
  const close = () => { try { localStorage.setItem(KEY, APP_VERSION) } catch { /* ignoré */ } setOpen(false) }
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

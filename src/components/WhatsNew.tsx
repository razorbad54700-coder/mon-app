import { useEffect, useState } from 'react'
import { APP_VERSION } from '../lib/api'

// « Quoi de neuf ? » : s'affiche une fois par version, puis plus.
const KEY = 'whatsnew:last'
const NEWS: { icon: string; title: string; text: string }[] = [
  { icon: '🛍️', title: 'Boutique, réglages et classements en pages larges', text: 'Un menu à gauche et beaucoup plus de place pour voir tes objets. Les pseudos ne sont plus coupés.' },
  { icon: '🎨', title: 'Nouveaux thèmes', text: 'Néon, Forêt et Rose, avec un aperçu avant de choisir (Réglages > Apparence).' },
  { icon: '🔔', title: 'Notifications flottantes', text: '« Acheté », « Copié », erreurs… : des messages clairs en bas à droite, sans fenêtre qui bloque.' },
  { icon: '❓', title: 'Confirmations plus propres', text: 'Supprimer, bloquer, quitter : une vraie fenêtre de l’appli à la place des pop-ups du navigateur.' },
  { icon: '📅', title: 'Jours dans la conversation', text: 'Les messages sont séparés par « Aujourd’hui », « Hier » puis la date.' },
  { icon: '📞', title: 'Appels privés', text: 'Appelle un ami directement depuis votre conversation, même pendant que tu joues.' },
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

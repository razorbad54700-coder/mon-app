import { getServerAddress } from './api'

// Emojis des badges (les noms/descriptions viennent du serveur)
export const BADGE_EMOJI: Record<string, string> = {
  first_msg: '🎉', chatty: '💬', talker: '🎙️', streamer: '🖥️', clipper: '🎬', loyal: '🔥', rich: '💰', collector: '🛍️',
  gamer: '🎮', founder: '👑', vip: '💎',
}

// Feuille de style des cosmétiques (cadres, effets de pseudo, bannières, titres) : générée par le serveur.
// Elle est gardée en mémoire locale pour que l'affichage soit correct dès l'ouverture, même avant la réponse du serveur.
const KEY = 'monapp_cosmetics_css'
const ID = 'monapp-cosmetics'

function inject(css: string) {
  let el = document.getElementById(ID) as HTMLStyleElement | null
  if (!el) {
    el = document.createElement('style')
    el.id = ID
    document.head.appendChild(el)
  }
  if (el.textContent !== css) el.textContent = css
}

export async function loadCosmetics(): Promise<void> {
  try {
    const cached = localStorage.getItem(KEY)
    if (cached) inject(cached)
  } catch { /* stockage indisponible */ }
  const base = getServerAddress()
  if (!base) return
  try {
    const res = await fetch(base + '/api/cosmetics.css')
    if (!res.ok) return
    const css = await res.text()
    if (!css.includes('@keyframes')) return // réponse inattendue (ex. page d'erreur) : on ne touche à rien
    inject(css)
    try { localStorage.setItem(KEY, css) } catch { /* quota : tant pis */ }
  } catch { /* serveur injoignable : le cache suffit */ }
}

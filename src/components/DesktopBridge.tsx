// Raccourcis (mute / sourdine / clip) et overlay en jeu. Invisible : ne dessine rien.
import { useEffect, useRef } from 'react'
import * as api from '../lib/api'
import { usePrefs } from '../lib/prefs'
import { saveReplay, toggleDeafen, toggleMute, useVoice } from '../lib/voice'

type Desk = { onShortcut?: (cb: (name: string) => void) => () => void; overlay?: (p: { list: { name: string; avatar: string | null; speaking: boolean }[]; corner: string }) => void }
const desk = () => (window as unknown as { monappDesktop?: Desk }).monappDesktop

export default function DesktopBridge({ members }: { members: api.Member[] }) {
  const v = useVoice()
  const prefs = usePrefs()
  const last = useRef('')

  useEffect(() => {
    const run = (n: string) => { if (n === 'mute') toggleMute(); else if (n === 'deafen') toggleDeafen(); else if (n === 'clip') saveReplay() }
    const d = desk()
    if (d?.onShortcut) return d.onShortcut(run) // appli PC : raccourcis globaux (marchent aussi dans un jeu)
    const h = (e: KeyboardEvent) => { // navigateur : seulement quand l'onglet est au premier plan
      if (!(e.ctrlKey || e.metaKey) || !e.shiftKey) return
      const n = e.code === 'KeyM' ? 'mute' : e.code === 'KeyD' ? 'deafen' : e.code === 'KeyK' ? 'clip' : ''
      if (n) { e.preventDefault(); run(n) }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  useEffect(() => {
    const d = desk()
    if (!d?.overlay) return
    const list = prefs.overlay && v.channelId
      ? v.participants.map((p) => {
          const m = members.find((x) => x.id === p.userId)
          return { name: m ? api.displayName(m) : 'Quelqu’un', avatar: m?.avatar_url ?? null, speaking: v.speaking.includes(p.userId) }
        })
      : []
    const key = JSON.stringify([list, prefs.overlayCorner])
    if (key === last.current) return
    last.current = key
    d.overlay({ list, corner: prefs.overlayCorner })
  }, [v.participants, v.speaking, v.channelId, prefs.overlay, prefs.overlayCorner, members])

  return null
}

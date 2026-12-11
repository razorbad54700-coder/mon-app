// Salle de jeux : état de la partie du salon, décalage d'horloge, compte à rebours.
import { useEffect, useRef, useState } from 'react'
import * as api from './api'
import { subscribe } from './events'

export type Skew = { current: number }

export function useArcade(channelId: string | null): { session: api.ArcadeSession | null; skew: Skew } {
  const [session, setSession] = useState<api.ArcadeSession | null>(null)
  const skew = useRef(0)
  useEffect(() => {
    if (!channelId) return
    let dead = false
    setSession(null)
    const apply = (s: api.ArcadeSession | null) => {
      if (s) skew.current = s.now - Date.now()
      setSession(s)
    }
    const load = () => api.arcadeCurrent(channelId).then((r) => { if (!dead) apply(r.session) }).catch(() => undefined)
    void load()
    const off = subscribe((type, data) => {
      if (type === 'arcade' && data.channelId === channelId) apply(data.session)
      else if (type === 'open') void load()
    })
    return () => { dead = true; off() }
  }, [channelId])
  return { session, skew }
}

// Secondes restantes jusqu'à `deadline` (horodatage serveur), rafraîchies 4 fois par seconde.
export function useCountdown(deadline: number, skew: Skew): number {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 250)
    return () => clearInterval(t)
  }, [])
  return Math.max(0, Math.ceil((deadline - (Date.now() + skew.current)) / 1000))
}

export function hue(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360
  return h
}

export const PLAYER_COLORS = ['#5865f2', '#f0b232', '#23a55a', '#f23f43', '#00b0f4', '#d946ef', '#fb923c', '#a3e635', '#2dd4bf', '#f472b6']
export const colorOf = (s: api.ArcadeSession, uid: string) => PLAYER_COLORS[Math.max(0, s.players.findIndex((p) => p.id === uid)) % PLAYER_COLORS.length]
export const nameOf = (s: api.ArcadeSession, uid: string) => s.players.find((p) => p.id === uid)?.name ?? 'Joueur'

export type GameProps = {
  s: api.ArcadeSession
  me: string
  act: (a: Record<string, unknown>) => Promise<void>
  skew: Skew
  // écoute des évènements légers (traits de dessin, progression) ; renvoie la fonction de désabonnement
  fx: (fn: (d: Record<string, any>) => void) => () => void // eslint-disable-line @typescript-eslint/no-explicit-any
}

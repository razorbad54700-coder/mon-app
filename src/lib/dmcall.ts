// Appels privés : état de la sonnerie (entrant / sortant) et actions. La voix elle-même passe par voice.ts.
import { useEffect, useState } from 'react'
import * as api from './api'
import { subscribe } from './events'
import { startRing, stopRing, playUi } from './sounds'
import { getVoiceState, joinVoice, leaveVoice } from './voice'

export type DmCallUi = {
  incoming: { dmId: string; from: api.User; until: number } | null
  ringing: { dmId: string } | null // j'appelle, ça sonne chez l'autre
  active: { dmId: string; since: number } | null
  ended: { dmId: string; reason: string; byMe: boolean; k: number } | null // dernier événement de fin (pour afficher un message)
  error: string | null
}
let ui: DmCallUi = { incoming: null, ringing: null, active: null, ended: null, error: null }
let myId = ''
let inTimer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<() => void>()
function set(p: Partial<DmCallUi>) {
  ui = { ...ui, ...p }
  listeners.forEach((l) => l())
}
export const initDmCall = (meId: string) => { myId = meId }
export function useDmCall(): DmCallUi {
  const [s, setS] = useState(ui)
  useEffect(() => {
    const l = () => setS(ui)
    listeners.add(l)
    l()
    return () => { listeners.delete(l) }
  }, [])
  return s
}

function showIncoming(dmId: string, from: api.User, ringMs: number, at = Date.now()) {
  if (inTimer) clearTimeout(inTimer)
  const until = at + ringMs + 2000
  set({ incoming: { dmId, from, until }, ended: null })
  startRing('in')
  inTimer = setTimeout(() => clearIncoming(), Math.max(1000, until - Date.now()))
}
function clearIncoming() {
  if (inTimer) clearTimeout(inTimer)
  inTimer = null
  if (!ui.ringing) stopRing()
  if (ui.incoming) set({ incoming: null })
}

subscribe((type, data) => {
  if (type === 'dm_call') showIncoming(data.dmId, { ...data.from, avatar_url: api.absUrl(data.from.avatar_url) } as api.User, Number(data.ringMs) || 45000, Number(data.at) || Date.now())
  else if (type === 'dm_call_state' && data.status === 'active') {
    stopRing()
    set({ ringing: null, active: { dmId: data.dmId, since: Number(data.since) || Date.now() } })
    playUi('join')
  } else if (type === 'dm_call_end') {
    if (inTimer) clearTimeout(inTimer)
    inTimer = null
    stopRing()
    const had = ui.incoming?.dmId === data.dmId || ui.ringing?.dmId === data.dmId || ui.active?.dmId === data.dmId
    set({ incoming: ui.incoming?.dmId === data.dmId ? null : ui.incoming, ringing: ui.ringing?.dmId === data.dmId ? null : ui.ringing, active: ui.active?.dmId === data.dmId ? null : ui.active, ended: had ? { dmId: data.dmId, reason: String(data.reason), byMe: data.by === myId, k: Date.now() } : ui.ended })
  }
})
// Si on quitte l'appel (bouton raccrocher), l'état « actif » ou « ça sonne » s'efface aussi
export function syncWithVoice(channelId: string | null) {
  if (ui.active && ui.active.dmId !== channelId) set({ active: null })
  if (ui.ringing && ui.ringing.dmId !== channelId) { stopRing(); set({ ringing: null }) }
}

export async function startDmCall(dmId: string) {
  if (!myId) return
  set({ ringing: { dmId }, ended: null, error: null })
  startRing('out')
  await joinVoice(dmId, myId, api.dmCallStart)
  const v = getVoiceState()
  if (v.channelId !== dmId) { // l'appel n'a pas pu démarrer
    stopRing()
    set({ ringing: null, error: v.error || "L'appel n'a pas pu démarrer." })
  }
}
export async function acceptDmCall(dmId: string) {
  if (!myId) return
  clearIncoming()
  stopRing()
  set({ error: null })
  await joinVoice(dmId, myId, api.dmCallAccept)
  const v = getVoiceState()
  if (v.channelId !== dmId) set({ error: v.error || 'Cet appel est déjà terminé.' })
  else set({ active: { dmId, since: Date.now() } })
}
export async function declineDmCall(dmId: string) {
  clearIncoming()
  await api.dmCallDecline(dmId).catch(() => {})
}
export async function hangUp() {
  stopRing()
  await leaveVoice()
}
// Au démarrage de l'appli : s'il y a déjà un appel qui sonne pour moi (appli ouverte en retard)
export async function checkPendingCalls() {
  try {
    const calls = await api.dmCalls()
    const c = calls.find((x) => x.incoming && x.status === 'ringing' && x.from)
    if (c && c.from) showIncoming(c.dmId, c.from, Math.max(3000, 45000 - (Date.now() - c.at)))
  } catch { /* pas grave */ }
}

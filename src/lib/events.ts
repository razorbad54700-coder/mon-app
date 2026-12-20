// Flux d'événements en direct envoyés par le serveur (nouveaux messages, etc.)
import { getServerAddress, getToken } from './api'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Listener = (type: string, data: any) => void

const listeners = new Set<Listener>()
let source: EventSource | null = null

export function subscribe(fn: Listener): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

let retryTimer: ReturnType<typeof setTimeout> | null = null
let retryDelay = 2000

export function stopEvents() {
  if (retryTimer) { clearTimeout(retryTimer); retryTimer = null }
  source?.close()
  source = null
}

export function startEvents() {
  stopEvents()
  const base = getServerAddress()
  const token = getToken()
  if (!base || !token) return
  const es = new EventSource(`${base}/api/events?token=${encodeURIComponent(token)}`)
  source = es
  for (const type of ['message', 'message_deleted', 'reaction', 'refresh', 'voice', 'signal', 'sound', 'notice', 'message_edited', 'mention', 'social', 'founder_arrive', 'voice_invite', 'voice_move', 'reminder', 'arcade', 'arcade_fx', 'watch', 'dm_call', 'dm_call_end', 'dm_call_state']) {
    es.addEventListener(type, (ev) => {
      let data: unknown = {}
      try {
        data = JSON.parse((ev as MessageEvent).data)
      } catch {
        /* ignoré */
      }
      listeners.forEach((l) => l(type, data))
    })
  }
  es.onopen = () => { retryDelay = 2000; listeners.forEach((l) => l('open', {})) }
  // Le navigateur se reconnecte seul après une coupure réseau, mais pas après une réponse d'erreur du relais
  // (502/503…) : dans ce cas la connexion est fermée pour de bon. On la rouvre avec une attente croissante.
  es.onerror = () => {
    if (es.readyState !== EventSource.CLOSED || source !== es || retryTimer) return
    retryTimer = setTimeout(() => { retryTimer = null; if (source === es && getToken()) startEvents() }, retryDelay)
    retryDelay = Math.min(30000, retryDelay * 2)
  }
}

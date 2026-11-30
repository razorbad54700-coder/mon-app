// Mesure de latence vers le serveur Node.js : WebSocket (/ws/ping) quand c'est possible, sinon requêtes HTTP.
// On envoie une sonde toutes les 2 s ; sans réponse sous 3 s, elle compte comme perdue.
import { getServerAddress, pingServer } from './api'

export type LatencySample = { ms: number | null; loss: number; source: 'ws' | 'http' | null }

const EVERY = 2000
const TIMEOUT = 3000
const WINDOW = 20 // pertes calculées sur les 20 dernières sondes

export function startLatencyProbe(onSample: (s: LatencySample) => void): () => void {
  let stopped = false
  let ws: WebSocket | null = null
  let wsOk = false
  let wsFailedAt = 0
  let seq = 0
  const pending = new Map<number, { t: number; timer: ReturnType<typeof setTimeout> }>()
  const rtts: number[] = []
  const results: boolean[] = [] // true = reçue, false = perdue

  const publish = (source: 'ws' | 'http') => {
    const last = rtts.slice(-5)
    const ms = last.length ? Math.round([...last].sort((a, b) => a - b)[Math.floor(last.length / 2)]) : null // médiane : insensible aux pics isolés
    const lost = results.filter((r) => !r).length
    onSample({ ms, loss: results.length ? Math.round((lost / results.length) * 1000) / 10 : 0, source })
  }
  const record = (ok: boolean, rtt?: number, source: 'ws' | 'http' = 'ws') => {
    results.push(ok)
    if (results.length > WINDOW) results.shift()
    if (ok && rtt != null) { rtts.push(rtt); if (rtts.length > 10) rtts.shift() }
    publish(source)
  }

  const wsUrl = () => getServerAddress().replace(/^http/i, 'ws') + '/ws/ping'
  const openWs = () => {
    if (stopped || ws) return
    try {
      const sock = new WebSocket(wsUrl())
      ws = sock
      sock.onopen = () => { wsOk = true }
      sock.onmessage = (e) => {
        const id = Number(e.data)
        const p = pending.get(id)
        if (!p) return
        clearTimeout(p.timer)
        pending.delete(id)
        record(true, performance.now() - p.t, 'ws')
      }
      const down = () => {
        if (ws !== sock) return
        ws = null
        wsOk = false
        wsFailedAt = Date.now()
        for (const [, p] of pending) clearTimeout(p.timer)
        pending.clear()
      }
      sock.onclose = down
      sock.onerror = down
    } catch {
      ws = null
      wsFailedAt = Date.now()
    }
  }

  const tick = () => {
    if (stopped) return
    if (wsOk && ws && ws.readyState === WebSocket.OPEN) {
      const id = ++seq
      const timer = setTimeout(() => { if (pending.delete(id)) record(false, undefined, 'ws') }, TIMEOUT)
      pending.set(id, { t: performance.now(), timer })
      try { ws.send(String(id)) } catch { /* la fermeture sera détectée */ }
    } else {
      // Repli HTTP (serveur ancien, proxy qui refuse les WebSocket…) ; on retente le WebSocket toutes les 20 s
      if (!ws && Date.now() - wsFailedAt > 20000) openWs()
      const t = performance.now()
      const timer = setTimeout(() => record(false, undefined, 'http'), TIMEOUT)
      void pingServer().then(
        () => { clearTimeout(timer); record(true, performance.now() - t, 'http') },
        () => { clearTimeout(timer); record(false, undefined, 'http') },
      )
    }
  }

  openWs()
  const iv = setInterval(tick, EVERY)
  setTimeout(tick, 400)
  return () => {
    stopped = true
    clearInterval(iv)
    for (const [, p] of pending) clearTimeout(p.timer)
    pending.clear()
    try { ws?.close() } catch { /* ignoré */ }
    ws = null
  }
}

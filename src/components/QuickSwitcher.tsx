import { useEffect, useMemo, useRef, useState } from 'react'
import * as api from '../lib/api'

type Item = { key: string; label: string; hint: string; icon: string; go: () => void }

// Ctrl+K : aller n'importe où (serveur, salon, message privé) ou chercher un message.
export default function QuickSwitcher({
  servers, dms, currentServerId, onChannel, onServer, onDm, onClose,
}: {
  servers: api.ServerInfo[]
  dms: api.DmInfo[]
  currentServerId: string | null
  onChannel: (serverId: string, channelId: string) => void
  onServer: (serverId: string) => void
  onDm: (dmId: string) => void
  onClose: () => void
}) {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const [found, setFound] = useState<api.SearchResult[] | null>(null)
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { ref.current?.focus() }, [])

  const base = useMemo<Item[]>(() => {
    const out: Item[] = []
    for (const s of servers) {
      out.push({ key: 's' + s.id, label: s.name, hint: 'Serveur', icon: '🏠', go: () => onServer(s.id) })
      for (const c of s.channels) out.push({ key: 'c' + c.id, label: c.name, hint: s.name, icon: c.type === 'voice' ? '🔊' : '#', go: () => onChannel(s.id, c.id) })
    }
    for (const d of dms) out.push({ key: 'd' + d.id, label: d.peer.username, hint: 'Message privé', icon: '💬', go: () => onDm(d.id) })
    return out
  }, [servers, dms, onChannel, onServer, onDm])

  const needle = q.trim().toLowerCase()
  const items = useMemo(() => {
    if (found) return found.map((m): Item => ({
      key: 'm' + m.id, label: (m.content || '(pièce jointe)').slice(0, 90), hint: `#${m.channelName} · ${m.author?.username ?? ''}`, icon: '🔎',
      go: () => { if (currentServerId) onChannel(currentServerId, m.channelId) },
    }))
    if (!needle) return base.filter((i) => i.hint !== 'Serveur').slice(0, 30)
    const scored = base.map((i) => {
      const l = i.label.toLowerCase()
      const sc = l === needle ? 0 : l.startsWith(needle) ? 1 : l.includes(needle) ? 2 : i.hint.toLowerCase().includes(needle) ? 3 : 9
      return { i, sc }
    }).filter((x) => x.sc < 9).sort((a, b) => a.sc - b.sc)
    return scored.slice(0, 30).map((x) => x.i)
  }, [base, needle, found, currentServerId, onChannel])

  useEffect(() => { setSel(0) }, [q, found])

  async function search() {
    if (!currentServerId || needle.length < 2) return
    setBusy(true)
    try { setFound((await api.searchServer(currentServerId, q.trim())).results.slice(0, 30)) } catch { setFound([]) }
    setBusy(false)
  }
  function pick(i?: Item) { if (!i) return; i.go(); onClose() }

  return (
    <div className="qs-overlay" onMouseDown={onClose}>
      <div className="qs-box" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Aller à…">
        <input ref={ref} value={q} placeholder="Aller à un salon, un ami… (Entrée), ou Maj+Entrée pour chercher dans les messages"
          onChange={(e) => { setQ(e.target.value); setFound(null) }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose()
            else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(items.length - 1, s + 1)) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)) }
            else if (e.key === 'Enter') { e.preventDefault(); if (e.shiftKey) void search(); else pick(items[sel]) }
          }} />
        <div className="qs-list">
          {items.map((i, idx) => (
            <button key={i.key} className={'qs-item' + (idx === sel ? ' on' : '')} onMouseEnter={() => setSel(idx)} onClick={() => pick(i)}>
              <span style={{ width: 20, textAlign: 'center' }}>{i.icon}</span><span className="ellipsis">{i.label}</span><small>{i.hint}</small>
            </button>
          ))}
          {items.length === 0 && <div className="muted" style={{ padding: 14 }}>{busy ? 'Recherche…' : found ? 'Aucun message trouvé.' : 'Rien ne correspond. Maj+Entrée pour chercher dans les messages du serveur.'}</div>}
        </div>
        <div className="qs-foot">↑↓ choisir · Entrée ouvrir · Maj+Entrée chercher dans les messages · Échap fermer · Alt+↑/↓ salon précédent/suivant</div>
      </div>
    </div>
  )
}

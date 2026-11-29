import { useEffect, useState } from 'react'
import * as api from '../lib/api'
import Avatar from './Avatar'
import Icon from './Icon'

// Inviter quelqu'un dans un salon vocal. Le fondateur voit TOUS les comptes et peut « emmener » directement.
export default function InviteVoiceModal({ server, channel, me, members, inVoice, onClose }: {
  server: api.ServerInfo
  channel: api.Channel
  me: api.User
  members: api.Member[]
  inVoice: string[]
  onClose: () => void
}) {
  const [q, setQ] = useState('')
  const [all, setAll] = useState<api.AdminUser[]>([])
  const [done, setDone] = useState<Record<string, string>>({})
  const [err, setErr] = useState<string | null>(null)
  const founder = Boolean(me.founder)

  useEffect(() => {
    if (!founder) return
    const t = setTimeout(() => { api.adminUsers(q).then(setAll).catch(() => undefined) }, 200)
    return () => clearTimeout(t)
  }, [q, founder])

  const key = q.trim().toLowerCase()
  const fromMembers = members.filter((m) => m.id !== me.id && (!key || m.username.toLowerCase().includes(key) || api.displayName(m).toLowerCase().includes(key)))
  type Row = { id: string; name: string; avatar: string | null; sub: string; inVoice: boolean; member: boolean }
  const rows: Row[] = founder
    ? all.filter((u) => u.id !== me.id).map((u) => ({ id: u.id, name: u.username, avatar: u.avatar_url ? api.absUrl(u.avatar_url) : null, sub: u.status === 'offline' ? 'hors ligne' : 'en ligne', inVoice: inVoice.includes(u.id), member: members.some((m) => m.id === u.id) }))
    : fromMembers.map((m) => ({ id: m.id, name: api.displayName(m), avatar: m.avatar_url, sub: m.activity?.name ? `Joue à ${m.activity.name}` : m.status === 'offline' ? 'hors ligne' : 'en ligne', inVoice: inVoice.includes(m.id), member: true }))

  async function invite(r: Row) {
    try {
      const res = await api.inviteToVoice(r.id, channel.id)
      setDone((d) => ({ ...d, [r.id]: res.moved ? 'Emmené ✅' : 'Invité ✅' }))
      setErr(null)
    } catch (e) { setErr(e instanceof Error ? e.message : 'Erreur') }
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0 }}>Inviter dans <b>{channel.name}</b></h3>
          <button className="iconbtn" onClick={onClose}><Icon name="x" size={18} /></button>
        </div>
        <p className="muted" style={{ margin: '4px 0 10px' }}>
          {founder ? '👑 Fondateur : tu vois tous les comptes. Si la personne est déjà en vocal, elle est emmenée directement.' : `${server.name} · la personne reçoit une invitation et choisit de venir ou non.`}
        </p>
        <input autoFocus placeholder="Chercher quelqu’un…" value={q} onChange={(e) => setQ(e.target.value)} />
        {err && <div className="error" style={{ marginTop: 8 }}>{err}</div>}
        <div className="invite-list">
          {rows.map((r) => (
            <div key={r.id} className="invite-row">
              <Avatar url={r.avatar} name={r.name} size={36} />
              <div className="grow"><b>{r.name}</b><div className="muted small">{r.sub}{founder && !r.member ? ' · pas dans ce serveur' : ''}</div></div>
              {r.inVoice ? <span className="pill">déjà là</span> : done[r.id] ? <span className="ok">{done[r.id]}</span> : <button className={'small' + (founder ? ' gold' : '')} onClick={() => void invite(r)}>{founder ? '👑 Emmener' : 'Inviter'}</button>}
            </div>
          ))}
          {!rows.length && <p className="muted" style={{ padding: 12 }}>Personne trouvé.</p>}
        </div>
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Empty } from '../components/Ui'
import { Link } from 'react-router-dom'
import * as api from '../lib/api'
import Avatar from '../components/Avatar'
import { fxClass, styleOf } from '../lib/nameStyle'

const KINDS: { id: string; label: string; unit: string }[] = [
  { id: 'xp', label: '⭐ XP (serveur)', unit: 'XP' },
  { id: 'coins', label: '🪙 Pièces', unit: 'pièces' },
  { id: 'earned', label: '💰 Pièces gagnées', unit: 'pièces' },
  { id: 'messages', label: '💬 Messages', unit: 'messages' },
  { id: 'voice_min', label: '🎙 Vocal', unit: 'min' },
  { id: 'streak', label: '🔥 Meilleure série', unit: 'jours' },
]
const MEDAL = ['🥇', '🥈', '🥉']

export default function LeaderboardPage() {
  const [kind, setKind] = useState('xp')
  const [servers, setServers] = useState<api.ServerInfo[]>([])
  const [serverId, setServerId] = useState('')
  const [data, setData] = useState<{ me: { rank: number; value: number } | null; top: api.LeaderRow[] } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [meId, setMeId] = useState('')

  useEffect(() => {
    api.listServers().then((s) => { setServers(s); if (s[0]) setServerId((x) => x || s[0].id) }).catch(() => {})
    api.getMe().then((u) => setMeId(u.id)).catch(() => {})
  }, [])

  useEffect(() => {
    if (kind === 'xp' && !serverId) { setData(null); return }
    let alive = true
    setErr(null)
    api.getLeaderboard(kind, kind === 'xp' ? serverId : undefined)
      .then((d) => { if (alive) setData(d) })
      .catch((e) => { if (alive) { setData(null); setErr(e instanceof Error ? e.message : 'Erreur') } })
    return () => { alive = false }
  }, [kind, serverId])

  const unit = KINDS.find((k) => k.id === kind)?.unit ?? ''

  return (
    <div className="center shop-page">
      <div className="shop-layout settings-layout">
        <aside className="shop-side">
          <h1 style={{ margin: 0, fontSize: 22 }}>🏆 Classements</h1>
          <div className="tabs shop-vtabs" role="tablist">
            {KINDS.map((k) => <button key={k.id} role="tab" aria-selected={kind === k.id} className={kind === k.id ? 'on' : 'ghost'} onClick={() => setKind(k.id)}>{k.label}</button>)}
          </div>
          <Link to="/"><button className="ghost full">← Retour à l’accueil</button></Link>
        </aside>
        <section className="shop-main">
        {kind === 'xp' && (
          servers.length === 0
            ? <Empty icon="🌐" title="Aucun serveur" text="Rejoins un serveur pour voir son classement d’XP." />
            : <select value={serverId} onChange={(e) => setServerId(e.target.value)} aria-label="Serveur">{servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        )}
        {err && <div className="error">{err}</div>}
        {data && data.me && <p className="muted">Ta place : <b>#{data.me.rank}</b> avec {data.me.value} {unit}</p>}
        <div style={{ marginTop: 8 }}>
          {data?.top.map((r) => (
            <div key={r.user.id} className={'lb-row' + (r.user.id === meId ? ' me' : '')}>
              <span className="lb-rank">{MEDAL[r.rank - 1] ?? r.rank}</span>
              <Avatar url={r.user.avatar_url} name={r.user.username} size={36} frame={r.user.frame} />
              <span className={'ellipsis ' + (fxClass(r.user.name_fx) ?? '')} style={{ ...styleOf(r.user as api.User) }}>{r.user.username}</span>
              {r.level !== undefined && <span className="lvl-pill" style={{ margin: 0 }}>Niv. {r.level}</span>}
              <span className="lb-val">{r.value} <span className="muted" style={{ fontWeight: 400 }}>{unit}</span></span>
            </div>
          ))}
          {data && data.top.length === 0 && <Empty icon="🏆" title="Personne dans ce classement" text="Joue, discute ou termine des quêtes pour apparaître ici." />}
          {!data && !err && !(kind === 'xp' && !serverId) && <div className="skeleton" aria-busy="true"><span className="sk" style={{ height: 46 }} /><span className="sk" style={{ height: 46 }} /><span className="sk" style={{ height: 46 }} /></div>}
        </div>
        </section>
      </div>
    </div>
  )
}

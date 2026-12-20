import { askText, askConfirm } from '../lib/dialog'
import { useEffect, useState } from 'react'
import * as api from '../lib/api'
import Avatar from './Avatar'
import { fxClass, gradientCss, styleOf, statusLabel } from '../lib/nameStyle'
import { BADGE_EMOJI } from '../lib/cosmetics'

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Erreur')

export default function MemberCard({
  server, member, meId, onChanged, onClose, onOpenDm,
}: {
  onOpenDm?: (userId: string) => void
  server: api.ServerInfo
  member: api.Member
  meId: string
  onChanged: () => Promise<void>
  onClose: () => void
}) {
  const [prof, setProf] = useState<api.FullProfile | null>(null)
  const [games, setGames] = useState<api.Game[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [nick, setNick] = useState(member.nick ?? '')
  const p = server.perms
  const mine = member.id === meId
  const myRank = server.isOwner ? Infinity : Math.max(0, ...server.myRoles.map((id) => server.roles.find((r) => r.id === id)?.rank ?? 0))
  const theirRank = member.isOwner ? Infinity : Math.max(0, ...member.roles.map((id) => server.roles.find((r) => r.id === id)?.rank ?? 0))
  const above = !member.isOwner && (server.isOwner || myRank > theirRank)

  useEffect(() => {
    api.getProfile(member.id, server.id).then((r) => setProf(r.user)).catch(() => {})
    api.getUserGames(member.id).then((r) => setGames(r.games)).catch(() => {})
  }, [member.id, server.id])

  async function run(fn: () => Promise<unknown>) {
    try {
      await fn()
      setErr(null)
    } catch (e) {
      setErr(errMsg(e))
    }
    await onChanged()
  }
  const u = prof ?? member
  const [mod, setMod] = useState<api.ModInfo | null>(null)
  const [warnText, setWarnText] = useState('')
  const [noteText, setNoteText] = useState('')
  const canMod = Boolean(server.perms.moderate_members) && member.id !== meId && above
  const loadMod = () => { if (canMod) api.getModInfo(server.id, member.id).then(setMod).catch(() => {}) }
  useEffect(loadMod, [member.id, server.id, canMod]) // eslint-disable-line react-hooks/exhaustive-deps
  const assignable = server.roles.filter((r) => r.rank < myRank)

  return (
    <div className="overlay" onClick={onClose}>
      <div className="card profile-card" onClick={(e) => e.stopPropagation()} style={{ background: prof?.card_colors?.length ? gradientCss(prof.card_colors, prof.card_angle ?? 135) : undefined, boxShadow: prof?.profile_accent ? `0 0 0 2px ${prof.profile_accent}` : undefined, position: 'relative' }}>
        {u.profile_fx && <div className={'pfx ' + u.profile_fx} aria-hidden="true" />}
        <div className={'banner-img ' + (prof?.banner_fx ?? '')} style={{ background: prof?.banner_url ? `center/cover url(${prof.banner_url})` : prof?.banner_colors?.length ? gradientCss(prof.banner_colors, prof.banner_angle ?? 135) : u.banner_color || 'linear-gradient(90deg, var(--accent), #00e5ff55)' }} />
        <div className="row" style={{ marginTop: -34, padding: '0 6px' }}>
          <Avatar url={u.avatar_url} name={u.username} status={u.status} size={72} frame={u.frame} />
          <div style={{ minWidth: 0 }}>
            <div className={'ellipsis ' + (fxClass(u.name_fx) ?? '')} style={{ fontSize: 20, ...styleOf(u) }}>{api.displayName(member)}{member.isOwner && ' 👑'}</div>
            <div className="muted">{member.nick ? `${u.username} · ` : ''}{u.pronouns}{u.pronouns && ' · '}{statusLabel(u.status)}</div>
            {member.level !== undefined && <div className="lvl-pill" title={`${member.xp ?? 0} XP sur ce serveur`}>Niv. {member.level}</div>}
          </div>
        </div>
        {u.title && <div className="title-tag" data-r={u.title_rarity ?? undefined}>{u.title}</div>}
        {prof && prof.badges.length > 0 && <div className="badges">{prof.badges.map((b) => <span key={b} title={b}>{BADGE_EMOJI[b] ?? '🏅'}</span>)}</div>}
        {u.custom_status && <p>{u.custom_status.emoji} {u.custom_status.text}</p>}
        {prof?.tagline && <div className="muted">{prof.tagline}</div>}
        {u.bio && <p style={{ whiteSpace: 'pre-wrap', color: prof?.bio_color || undefined }}>{u.bio}</p>}
        {prof?.location && <div className="muted">📍 {prof.location}</div>}
        {prof?.links.map((l) => <div key={l.url}><a href={l.url} target="_blank" rel="noreferrer">🔗 {l.label}</a></div>)}
        {games.length > 0 && (
          <div style={{ margin: '10px 0' }}>
            <div className="section-title"><span>JEUX</span></div>
            {[...games].sort((a, b) => Number(b.favorite) - Number(a.favorite) || Number(b.status === 'playing') - Number(a.status === 'playing')).slice(0, 6).map((g) => (
              <div key={g.name} className="row" style={{ fontSize: 14, margin: '3px 0' }}>
                <span>{g.emoji}</span><span className="ellipsis grow">{g.favorite && '⭐ '}{g.name}</span>
                <span className="muted">{g.status === 'playing' ? 'joue en ce moment' : api.GAME_STATUS_LABEL[g.status]}</span>
              </div>
            ))}
            {games.length > 6 && <div className="muted">+ {games.length - 6} autres</div>}
          </div>
        )}
        <div className="chips" style={{ margin: '10px 0' }}>
          {member.roles.map((id) => server.roles.find((r) => r.id === id)).filter(Boolean).map((r) => (
            <span key={r!.id} className="chip"><span className="dot" style={{ background: r!.color || '#999' }} /> {r!.name}</span>
          ))}
        </div>
        <div className="muted">Membre depuis le {new Date(member.joined).toLocaleDateString('fr-FR')}</div>

        {(mine ? p.change_nickname : p.manage_nicknames && above) && (
          <>
            <label>Surnom sur ce serveur</label>
            <div className="row">
              <input value={nick} placeholder={member.username} onChange={(e) => setNick(e.target.value)} />
              <button className="small" onClick={() => void run(() => api.setNick(server.id, member.id, nick.trim() || null))}>OK</button>
            </div>
          </>
        )}

        {p.manage_roles && !member.isOwner && (mine || above) && assignable.length > 0 && (
          <>
            <label>Rôles</label>
            {assignable.map((r) => (
              <label key={r.id} className="perm">
                <input type="checkbox" checked={member.roles.includes(r.id)} onChange={(e) =>
                  void run(() => api.setMemberRoles(server.id, member.id, e.target.checked ? [...member.roles, r.id] : member.roles.filter((x) => x !== r.id)))} />
                <span><span className="dot" style={{ background: r.color || '#999' }} /> {r.name}</span>
              </label>
            ))}
          </>
        )}

        {member.timeoutUntil && member.timeoutUntil > Date.now() && <div className="banner" style={{ marginTop: 10, borderRadius: 6 }}>En pause jusqu&apos;à {new Date(member.timeoutUntil).toLocaleString('fr-FR')}</div>}
        {canMod && (
          <div className="modbox">
            <div className="section-title" style={{ marginTop: 0 }}><span>Modération</span></div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
              {[[5, '5 min'], [60, '1 h'], [1440, '1 jour'], [10080, '1 semaine']].map(([m, l]) => (
                <button key={m} className="small ghost" onClick={() => void run(async () => { await api.timeoutMember(server.id, member.id, m as number); loadMod() })}>Pause {l}</button>
              ))}
              {mod?.timeoutUntil && <button className="small" onClick={() => void run(async () => { await api.timeoutMember(server.id, member.id, 0); loadMod() })}>Lever la pause</button>}
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              <input placeholder="Raison de l'avertissement" maxLength={200} value={warnText} onChange={(e) => setWarnText(e.target.value)} />
              <button className="small" disabled={!warnText.trim()} onClick={() => void run(async () => { await api.warnMember(server.id, member.id, warnText); setWarnText(''); loadMod() })}>Avertir</button>
            </div>
            {mod?.warns.map((w) => (
              <div key={w.id} className="modline"><span><b>{w.byName}</b> : {w.reason} <span className="muted">({new Date(w.at).toLocaleDateString('fr-FR')})</span></span>
                <button className="iconbtn" title="Retirer" onClick={() => void run(async () => { await api.deleteWarn(server.id, member.id, w.id); loadMod() })}>×</button></div>
            ))}
            <div className="row" style={{ marginTop: 8 }}>
              <input placeholder="Note privée (visible seulement des modérateurs)" maxLength={300} value={noteText} onChange={(e) => setNoteText(e.target.value)} />
              <button className="small ghost" disabled={!noteText.trim()} onClick={() => void run(async () => { await api.noteMember(server.id, member.id, noteText); setNoteText(''); loadMod() })}>Noter</button>
            </div>
            {mod?.notes.map((n) => (
              <div key={n.id} className="modline"><span className="muted"><b>{n.by}</b> : {n.text}</span>
                <button className="iconbtn" title="Retirer" onClick={() => void run(async () => { await api.deleteNote(server.id, member.id, n.id); loadMod() })}>×</button></div>
            ))}
          </div>
        )}
        <div className="row" style={{ marginTop: 14, flexWrap: 'wrap' }}>
          {!mine && onOpenDm && <button className="small" onClick={() => onOpenDm(member.id)}>Message privé</button>}
          {!mine && <button className="small ghost" onClick={() => void run(async () => { const r = await api.addFriendById(member.id); setErr(r.state === 'friend' ? null : 'Demande d\'ami envoyée') })}>Ajouter en ami</button>}
          {!mine && <button className="small danger" onClick={() => { void (async () => { if ((await askConfirm(`Bloquer ${member.username} ?`))) void run(async () => { await api.blockUser(member.id); onClose() }) })()}}>Bloquer</button>}
          {!mine && p.kick_members && above && (
            <button className="small danger" onClick={() => { void (async () => { if ((await askConfirm(`Exclure ${member.username} ?`))) void run(async () => { await api.kickMember(server.id, member.id); onClose() }) })()}}>Exclure</button>
          )}
          {!mine && p.ban_members && above && (
            <button className="small danger" onClick={() => void (async () => { const r = await askText(`Bannir ${member.username} ? Raison (facultatif)`); if (r === null) return; const h = await askText('Durée en heures (0 = définitif)', '0'); if (h === null) return; void run(async () => { await api.banMember(server.id, member.id, r, Number(h) || 0); onClose() }) })()}>Bannir</button>
          )}
          <button className="small ghost" onClick={onClose}>Fermer</button>
        </div>
        {err && <div className="error">{err}</div>}
      </div>
    </div>
  )
}

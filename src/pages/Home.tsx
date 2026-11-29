import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from '../lib/api'
import { useAuth } from '../lib/auth'
import Avatar from '../components/Avatar'
import ServerModal from '../components/ServerModal'
import ChatView from '../components/ChatView'
import VoiceRoom from '../components/VoiceRoom'
import ServerSettings from '../components/ServerSettings'
import MemberCard from '../components/MemberCard'
import FriendsPage from '../components/FriendsPage'
import { getPrefs } from '../lib/prefs'
import { playMessageSound } from '../lib/sounds'
import { subscribe } from '../lib/events'
import { leaveVoice, toggleDeafen, toggleMute, useVoice } from '../lib/voice'
import { STATUSES, fxClass, gradientCss, statusLabel, styleOf } from '../lib/nameStyle'
import Icon from '../components/Icon'
import FounderArrival from '../components/FounderArrival'

type View = 'channels' | 'main' | 'members'
const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Erreur')

export default function Home() {
  const { profile, update, logout } = useAuth()
  const v = useVoice()
  const [servers, setServers] = useState<api.ServerInfo[]>([])
  const [selId, setSelId] = useState<string | null>(null)
  const [chanId, setChanId] = useState<string | null>(null)
  const [members, setMembers] = useState<api.Member[]>([])
  const [view, setView] = useState<View>('channels')
  const [modal, setModal] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [newChannel, setNewChannel] = useState<string | null>(null)
  const [newChannelType, setNewChannelType] = useState<'text' | 'voice'>('text')
  const [settings, setSettings] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [unread, setUnread] = useState<Record<string, number>>({})
  const [openMember, setOpenMember] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [upd, setUpd] = useState<api.UpdateInfo | null>(null)
  const [pub, setPub] = useState<{ url: string | null; web: boolean }>({ url: null, web: false })
  const [dms, setDms] = useState<api.DmInfo[]>([])
  const [updHidden, setUpdHidden] = useState(false)
  const [dmId, setDmId] = useState<string | null>(null)
  const [pings, setPings] = useState<Record<string, number>>({})
  const [pending, setPending] = useState(0)
  const [menu, setMenu] = useState(false)
  const [pop, setPop] = useState(false)
  const [arrival, setArrival] = useState<{ server: string; who: string; welcome?: boolean } | null>(null)
  const [closed, setClosed] = useState<Record<string, boolean>>({})

  const server = selId === '__home' ? null : servers.find((s) => s.id === selId) ?? servers[0] ?? null

  // Le fondateur : annonce spectaculaire à chaque arrivée sur un serveur (le serveur limite à 1 fois / 5 min)
  const curServerId = server?.id
  useEffect(() => {
    if (profile.founder && curServerId) void api.founderArrive(curServerId).catch(() => undefined)
  }, [curServerId, profile.founder])
  // Et un accueil royal à la connexion
  useEffect(() => {
    if (!profile.founder) return
    try { if (sessionStorage.getItem('founderWelcome')) return; sessionStorage.setItem('founderWelcome', '1') } catch { /* ignoré */ }
    setArrival({ server: '', who: profile.username, welcome: true })
  }, [profile.founder, profile.username])
  const channel = server?.channels.find((c) => c.id === chanId) ?? server?.channels[0] ?? null
  const serverId = server?.id ?? null
  const perms = server?.perms ?? {}
  const canSettings = Boolean(perms.moderate_members || perms.manage_server || perms.manage_roles || perms.manage_channels || perms.manage_soundboard || perms.ban_members)
  const homeMode = !server
  const activeDm = dms.find((d) => d.id === dmId) ?? null
  const open = useRef({ channel: homeMode ? dmId ?? undefined : channel?.id, status: profile?.status, me: profile?.id })
  open.current = { channel: homeMode ? dmId ?? undefined : channel?.id, status: profile?.status, me: profile?.id }

  const refreshDms = useCallback(async () => {
    try {
      setDms(await api.listDms())
      const f = await api.getFriends()
      setPending(f.incoming.length)
    } catch { /* hors ligne : on réessaiera */ }
  }, [])
  const clearChan = (id: string) => {
    setUnread((u) => ({ ...u, [id]: 0 }))
    setPings((u) => ({ ...u, [id]: 0 }))
  }
  // Un faux « serveur » pour réutiliser l'écran de chat dans les messages privés
  const dmServer: api.ServerInfo = {
    id: 'dm', name: 'Messages privés', description: '', icon_url: null, isOwner: false, invite: null, channels: [], roles: [], myRoles: [], nick: null,
    needsAccept: false, community: { enabled: false, rules: '', welcome: '', requireAccept: false, public: false }, memberCount: 2, voice: {}, sounds: [],
    perms: { send_messages: true, attach_files: true, add_reactions: true },
    settings: { maxMessageLength: 2000, allowGifs: true },
  }
  const dmMembers = (activeDm && profile ? [profile, activeDm.peer] : []).map((u) => ({ ...u, roles: [], nick: null, joined: 0, isOwner: false })) as api.Member[]
  function notify(title: string, body: string) {
    if (!getPrefs().notify || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    try { new Notification(title, { body, silent: true }) } catch { /* ignoré */ }
  }
  async function openDmWith(userId: string) {
    try {
      const d = await api.openDm(userId)
      await refreshDms()
      setSelId('__home'); setDmId(d.id); setView('main'); setOpenMember(null)
      void api.markDmRead(d.id)
    } catch (e) { setError(errMsg(e)) }
  }

  const refreshServers = useCallback(async () => {
    try {
      setServers(await api.listServers())
      setError(null)
    } catch (e) {
      setError(errMsg(e))
    }
  }, [])

  const refreshMembers = useCallback(async () => {
    if (!serverId) return setMembers([])
    try {
      setMembers(await api.listMembers(serverId))
    } catch {
      /* le serveur a peut-être été supprimé : la liste des serveurs se mettra à jour */
    }
  }, [serverId])

  useEffect(() => {
    void refreshServers()
    const t = setInterval(() => void refreshServers(), 8000)
    return () => clearInterval(t)
  }, [refreshServers])
  // Nouvelle version disponible ? + adresse publique du serveur (pour inviter des amis)
  useEffect(() => {
    void api.checkUpdate().then(setUpd)
    const t = setInterval(() => void api.checkUpdate().then(setUpd), 30 * 60 * 1000)
    fetch(api.getServerAddress() + '/api/ping').then((r) => r.json()).then((j: { publicUrl?: string | null; web?: boolean }) => setPub({ url: j.publicUrl ?? null, web: Boolean(j.web) })).catch(() => {})
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    void refreshDms()
    const t = setInterval(() => void refreshDms(), 20000)
    if (typeof Notification !== 'undefined' && Notification.permission === 'default' && getPrefs().notify) void Notification.requestPermission()
    return () => clearInterval(t)
  }, [refreshDms])

  // Mises à jour instantanées envoyées par le serveur
  const latest = useRef({ refreshServers, refreshMembers, refreshDms })
  latest.current = { refreshServers, refreshMembers, refreshDms }
  useEffect(() => {
    return subscribe((type, data) => {
      if (type === 'refresh') {
        void latest.current.refreshServers()
        void latest.current.refreshMembers()
      } else if (type === 'voice') {
        void latest.current.refreshServers()
      } else if (type === 'founder_arrive') {
        setArrival({ server: data.serverName, who: data.username })
      } else if (type === 'notice') {
        setToast(data.text)
        setTimeout(() => setToast(null), 6000)
      } else if (type === 'social') {
        void latest.current.refreshDms()
      } else if (type === 'mention') {
        const cur = open.current
        const here = data.channelId === cur.channel && !document.hidden
        if (here) return
        if (!data.dm) setPings((u) => ({ ...u, [data.channelId]: (u[data.channelId] ?? 0) + 1 }))
        if (cur.status !== 'dnd') notify(data.dm ? `Message de ${data.by}` : `${data.by} dans #${data.channelName} (${data.serverName})`, data.text)
      } else if (type === 'message' && typeof data.channelId === 'string' && data.channelId.startsWith('dm')) {
        const cur = open.current
        void latest.current.refreshDms()
        if (data.author?.id === cur.me) return
        if (data.channelId === cur.channel && !document.hidden) void api.markDmRead(data.channelId)
        else if (cur.status !== 'dnd') playMessageSound()
      } else if (type === 'message') {
        const cur = open.current
        if (data.author?.id === cur.me) return
        if (data.channelId !== cur.channel || document.hidden) {
          setUnread((u) => ({ ...u, [data.channelId]: (u[data.channelId] ?? 0) + 1 }))
          if (cur.status !== 'dnd') playMessageSound()
        }
      }
    })
  }, [])

  useEffect(() => {
    void refreshMembers()
    const t = setInterval(() => void refreshMembers(), 8000)
    return () => clearInterval(t)
  }, [refreshMembers])

  async function act(fn: () => Promise<unknown>) {
    try {
      await fn()
      setError(null)
    } catch (e) {
      setError(errMsg(e))
    }
    await refreshServers()
    await refreshMembers()
  }

  if (!profile) return null

  function copyFullInvite() {
    if (!server?.invite) return
    const addr = pub.url ?? api.getServerAddress()
    const text = `Rejoins mon serveur « ${server.name} » sur MonApp !\nAdresse du serveur : ${addr}\nCode d'invitation : ${server.invite}\n` + (pub.web ? "Tu peux ouvrir l'adresse directement dans ton navigateur, ou utiliser l'appli." : "Utilise l'appli MonApp et tape cette adresse.")
    void navigator.clipboard?.writeText(text).then(() => { setToast('Invitation complète copiée : colle-la dans un message à ton ami ✅'); setTimeout(() => setToast(null), 4000) })
  }
  function copyInvite() {
    if (!server?.invite) return
    void navigator.clipboard?.writeText(server.invite).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }

  // Groupes : un par rôle « affiché à part » (du plus haut au plus bas), puis les autres, selon leur rôle le plus haut
  const hoisted = (server?.roles ?? []).filter((r) => r.hoist).sort((a, b) => b.rank - a.rank)
  const roleById = (id: string) => server?.roles.find((r) => r.id === id)
  const groupOf = (m: api.Member) => {
    const top = m.roles.map(roleById).filter((r): r is api.Role => Boolean(r?.hoist)).sort((a, b) => b.rank - a.rank)[0]
    return top ? top.id : m.isOwner ? 'owner' : 'members'
  }
  const sortM = (a: api.Member, b: api.Member) =>
    Number(a.status === 'offline') - Number(b.status === 'offline') || api.displayName(a).localeCompare(api.displayName(b))
  const grouped = [
    { id: 'owner', label: '👑 Propriétaire', list: members.filter((m) => m.isOwner && groupOf(m) === 'owner').sort(sortM) },
    ...hoisted.map((r) => ({ id: r.id, label: r.name, list: members.filter((m) => groupOf(m) === r.id).sort(sortM) })),
    { id: 'members', label: 'Membres', list: members.filter((m) => groupOf(m) === 'members').sort(sortM) },
  ].filter((g) => g.list.length > 0)
  const opened = members.find((m) => m.id === openMember)
  const totalUnread = Object.values(unread).reduce((a, b) => a + b, 0)

  const q = (id: string) => servers.flatMap((x) => x.channels).find((c) => c.id === id)
  const callChan = v.channelId ? q(v.channelId) : null
  const callServer = v.channelId ? servers.find((x) => x.channels.some((c) => c.id === v.channelId)) : null
  const groups: { name: string; list: api.Channel[] }[] = []
  for (const c of server?.channels ?? []) {
    const n = c.category || ''
    let g = groups.find((x) => x.name === n)
    if (!g) { g = { name: n, list: [] }; groups.push(g) }
    g.list.push(c)
  }
  groups.sort((x, y) => Number(Boolean(x.name)) - Number(Boolean(y.name)))
  const col = server?.settings?.colors ?? []
  const headBg = col.length ? { backgroundImage: gradientCss(col, server?.settings?.colorAngle ?? 135) } : undefined

  return (
    <div className="app3" data-view={view}>
      {/* Colonne des serveurs */}
      <nav className="rail">
        <button className={'rail-btn' + (!server ? ' active' : '')} title="Accueil" onClick={() => { setSelId('__home'); setView('channels'); setOpenMember(null); void refreshDms() }}>
          <Icon name="home" size={24} />
          {pending + dms.reduce((a, d) => a + d.unread, 0) > 0 && <span className="badge">{pending + dms.reduce((a, d) => a + d.unread, 0)}</span>}
        </button>
        <div className="rail-sep" />
        {servers.map((s) => (
          <button
            key={s.id}
            className={'rail-btn' + (s.id === server?.id ? ' active' : '')}
            title={s.name}
            onClick={() => { setSelId(s.id); setChanId(null); setView('channels'); setOpenMember(null); setMenu(false) }}
          >
            {s.icon_url ? <img src={s.icon_url} alt={s.name} className="rail-icon" /> : [...s.name][0]?.toUpperCase()}
            {s.channels.some((c) => unread[c.id] > 0) && s.id !== server?.id && <span className="badge">•</span>}
          </button>
        ))}
        <button className="rail-btn add" title="Créer ou rejoindre un serveur" onClick={() => setModal(true)}><Icon name="plus" size={24} /></button>
      </nav>

      {/* Salons */}
      <aside className="chanpanel">
        {server ? (
          <>
            <button className="panel-head" style={headBg} onClick={() => setMenu((x) => !x)}>
              <span className="ellipsis">{server.name}</span>
              <Icon name={menu ? 'x' : 'chevron'} size={18} />
            </button>
            {menu && (
              <div className="menu" onClick={() => setMenu(false)}>
                {server.invite && <button onClick={copyFullInvite}>Copier l&apos;invitation complète (adresse + code) <Icon name="copy" size={16} /></button>}
                {server.invite && <button onClick={copyInvite}>{copied ? 'Code copié !' : "Copier le code d'invitation"} <Icon name="copy" size={16} /></button>}
                {canSettings && <button onClick={() => setSettings(true)}>Paramètres du serveur{(server.reportsOpen ?? 0) > 0 ? ` (${server.reportsOpen} signalement${(server.reportsOpen ?? 0) > 1 ? 's' : ''})` : ''} <Icon name="gear" size={16} /></button>}
                {perms.manage_channels && <button onClick={() => setNewChannel('')}>Créer un salon <Icon name="plus" size={16} /></button>}
                {perms.manage_server && <button onClick={() => void act(() => api.resetInvite(server.id))}>Nouveau code d&apos;invitation <Icon name="refresh" size={16} /></button>}
                {!server.isOwner && <><div className="sep" /><button className="red" onClick={() => { if (confirm(`Quitter « ${server.name} » ?`)) void act(() => api.leaveServer(server.id)) }}>Quitter le serveur <Icon name="logout" size={16} /></button></>}
              </div>
            )}
            <div className="panel-scroll">
              {(server.description || server.settings?.motto) && <div className="panel-desc muted">{server.settings?.motto || server.description}</div>}
              {newChannel !== null && (
                <form
                  className="row"
                  style={{ margin: '6px 0' }}
                  onSubmit={(e) => {
                    e.preventDefault()
                    void act(() => api.createChannel(server.id, newChannel, newChannelType))
                    setNewChannel(null)
                  }}
                >
                  <input value={newChannel} onChange={(e) => setNewChannel(e.target.value)} placeholder="nom-du-salon" maxLength={32} autoFocus />
                  <select style={{ width: 'auto' }} value={newChannelType} onChange={(e) => setNewChannelType(e.target.value as 'text' | 'voice')}>
                    <option value="text">Texte</option>
                    <option value="voice">Vocal</option>
                  </select>
                  <button className="small">OK</button>
                </form>
              )}
              {groups.map((g) => (
                <div key={g.name || '_'}>
                  {g.name && (
                    <button className={'cat' + (closed[g.name] ? ' closed' : '')} onClick={() => setClosed((x) => ({ ...x, [g.name]: !x[g.name] }))}>
                      <Icon name="chevron" size={12} /> {g.name}
                    </button>
                  )}
                  {!g.name && groups.length > 1 && <div className="section-title"><span>Salons</span></div>}
                  <div className="channels">
                    {g.list.filter((c) => !closed[g.name] || c.id === channel?.id).map((c) => (
                      <div key={c.id}>
                        <div className={'channel' + (c.id === channel?.id ? ' active' : '')}>
                          <button className={'chan-name' + (unread[c.id] > 0 && c.id !== channel?.id ? ' unread' : '')} onClick={() => { setChanId(c.id); setView('main'); clearChan(c.id) }}>
                            <Icon name={c.type === 'voice' ? 'speaker' : c.readonly ? 'megaphone' : (c.roles?.length ? 'lock' : 'hash')} size={18} />
                            <span className="ellipsis" style={{ flex: 1 }}>{c.name}</span>
                            {pings[c.id] > 0 && c.id !== channel?.id ? <span className="badge">@{pings[c.id]}</span> : unread[c.id] > 0 && c.id !== channel?.id && <span className="dotbadge" />}
                          </button>
                        </div>
                        {c.type === 'voice' &&
                          (server.voice?.[c.id] ?? []).map((p) => {
                            const m = members.find((x) => x.id === p.userId)
                            return (
                              <div key={p.userId} className={'voice-user' + (v.speaking.includes(p.userId) ? ' speaking' : '')}>
                                <Avatar url={m?.avatar_url ?? null} name={m?.username ?? '?'} size={22} />
                                <span className="ellipsis" style={{ flex: 1 }}>{m ? api.displayName(m) : '…'}</span>
                                {p.deafened ? <Icon name="headphonesoff" size={14} /> : p.muted ? <Icon name="micoff" size={14} /> : null}
                                {p.camera && <Icon name="camera" size={14} />}{p.screen && <Icon name="screen" size={14} />}{p.recording && <Icon name="record" size={14} />}
                              </div>
                            )
                          })}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="panel-head" style={{ cursor: 'default' }}><span>Accueil</span></div>
            <div className="panel-scroll">
              <button className={'dm-item' + (!dmId ? ' active' : '')} onClick={() => { setDmId(null); setView('main') }}>
                <Icon name="users" size={22} /> <span style={{ flex: 1 }}>Amis</span>{pending > 0 && <span className="badge">{pending}</span>}
              </button>
              <button className="dm-item" onClick={() => setModal(true)}><Icon name="plus" size={22} /> Créer / rejoindre un serveur</button>
              <Link to="/boutique"><button className="dm-item" style={{ width: '100%' }}><Icon name="coin" size={22} /> Boutique</button></Link>
              <div className="section-title"><span>Messages privés</span></div>
              {dms.length === 0 && <div className="muted panel-desc">Clique sur un ami (ou un membre d&apos;un serveur) pour lui écrire.</div>}
              {dms.map((d) => (
                <button key={d.id} className={'dm-item' + (d.id === dmId ? ' active' : '')} onClick={() => { setDmId(d.id); setView('main'); void api.markDmRead(d.id).then(refreshDms) }}>
                  <Avatar url={d.peer.avatar_url} name={d.peer.username} status={d.peer.status} size={32} frame={d.peer.frame} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <div className="ellipsis" style={d.unread > 0 ? { color: '#fff', fontWeight: 700 } : undefined}>{api.displayName(d.peer)}</div>
                    {d.last && <div className="sub ellipsis">{d.last.mine ? 'Toi : ' : ''}{d.last.text}</div>}
                  </span>
                  {d.unread > 0 && <span className="badge">{d.unread}</span>}
                </button>
              ))}
            </div>
          </>
        )}

        {/* Barre d'appel */}
        {v.channelId && (
          <div className="callbar">
            <div className="state">Vocal connecté</div>
            <div className="sub ellipsis">{callChan?.name ?? '…'}{callServer ? ` / ${callServer.name}` : ''}</div>
            <div className="row">
              <button className="iconbtn" title="Revenir au salon vocal" onClick={() => { if (callServer) { setSelId(callServer.id); setChanId(v.channelId); setView('main') } }}><Icon name="speaker" size={18} /></button>
              <span style={{ flex: 1 }} />
              <button className="iconbtn" title="Quitter le vocal" onClick={() => void leaveVoice()}><Icon name="phoneoff" size={18} /></button>
            </div>
          </div>
        )}

        {/* Panneau utilisateur (en bas, comme Discord) */}
        <div className="userbar">
          <button className="who" onClick={() => setPop((x) => !x)} title="Mon profil et mon statut">
            <Avatar url={profile.avatar_url} name={profile.username} status={profile.status} size={34} frame={profile.frame} />
            <span style={{ minWidth: 0 }}>
              <div className={'name ellipsis ' + (fxClass(profile.name_fx) ?? '')} style={styleOf(profile)}>{profile.username}</div>
              <div className="sub ellipsis">{profile.custom_status ? `${profile.custom_status.emoji} ${profile.custom_status.text}` : statusLabel(profile.status)}</div>
            </span>
          </button>
          <button className={'iconbtn' + (v.muted ? ' on' : '')} title={v.muted ? 'Réactiver le micro' : 'Couper le micro'} onClick={toggleMute} disabled={!v.channelId}><Icon name={v.muted ? 'micoff' : 'mic'} size={20} /></button>
          <button className={'iconbtn' + (v.deafened ? ' on' : '')} title={v.deafened ? 'Réactiver le son' : 'Couper le son'} onClick={toggleDeafen} disabled={!v.channelId}><Icon name={v.deafened ? 'headphonesoff' : 'headphones'} size={20} /></button>
          <Link to="/profile"><button className="iconbtn" title="Paramètres utilisateur"><Icon name="gear" size={20} /></button></Link>
          {pop && (
            <div className="popover" onClick={() => setPop(false)}>
              {STATUSES.filter((s) => s.id !== 'offline').map((s) => (
                <button key={s.id} onClick={() => void update({ status: s.id as api.Status })}>
                  <span className="stat-dot" style={{ background: s.color }} /> {s.label} {profile.status === s.id && <Icon name="check" size={14} />}
                </button>
              ))}
              <div className="sep" />
              <Link to="/profile"><button><Icon name="gear" size={16} /> Mon profil</button></Link>
              <Link to="/boutique"><button><Icon name="coin" size={16} /> Boutique</button></Link>
              {profile.founder && <Link to="/admin"><button className="gold">👑 Panneau fondateur</button></Link>}
              <div className="sep" />
              <button onClick={() => void logout()}><Icon name="logout" size={16} /> Déconnexion</button>
            </div>
          )}
        </div>
      </aside>

      {/* Zone principale */}
      <main className="chat">
        {arrival && <FounderArrival server={arrival.server} who={arrival.who} welcome={arrival.welcome} onDone={() => setArrival(null)} />}
        {toast && <div className="toast" onClick={() => setToast(null)}>{toast}</div>}
        {!api.isHosted && upd?.enabled && upd.version && api.isNewer(upd.version, api.APP_VERSION) && !updHidden && (
          <div className="toast" style={{ background: '#5865f233', color: '#c9cdfb', top: toast ? 44 : 0 }}>
            Nouvelle version {upd.version} disponible (tu as la {api.APP_VERSION}).{' '}
            {(() => {
              const isApk = typeof (window as unknown as { Capacitor?: unknown }).Capacitor !== 'undefined'
              const a = upd.assets?.find((x) => x.name.toLowerCase().endsWith(isApk ? '.apk' : '.exe'))
              return <a href={a?.url ?? upd.page} target="_blank" rel="noreferrer">Télécharger</a>
            })()}{' '}
            <button className="small ghost" onClick={() => setUpdHidden(true)}>Plus tard</button>
          </div>
        )}
        {error && <div className="banner">{error}</div>}
        {homeMode ? (
          activeDm ? (
            <ChatView key={activeDm.id} server={dmServer} channel={{ id: activeDm.id, name: activeDm.peer.username, type: 'text', topic: '', slowmode: 0, readonly: false }} me={profile} members={dmMembers} dm={activeDm.peer} onChanged={() => void refreshDms()} />
          ) : (
            <FriendsPage onOpenDm={(id) => void openDmWith(id)} />
          )
        ) : server && channel ? (
          channel.type === 'voice' ? (
            <VoiceRoom key={channel.id} server={server} channel={channel} me={profile} members={members} />
          ) : (
            <ChatView key={channel.id} server={server} channel={channel} me={profile} members={members} onChanged={() => void refreshServers()} onJump={(cid) => { setChanId(cid); clearChan(cid) }} />
          )
        ) : (
          <div className="chat-body">
            <h2>Bienvenue sur MonApp</h2>
            <p className="muted">Choisis un serveur à gauche, ou crées-en un avec le bouton +.</p>
            <div className="row" style={{ marginTop: 12 }}>
              <button onClick={() => setModal(true)}>Créer / rejoindre un serveur</button>
              <Link to="/boutique"><button className="ghost">Boutique</button></Link>
              <Link to="/profile"><button className="ghost">Mon profil</button></Link>
            </div>
          </div>
        )}
      </main>

      {/* Membres */}
      <aside className="members">
        {server &&
          grouped.map((g) => (
            <div key={g.id}>
              <div className="section-title"><span>{g.label.toUpperCase()} — {g.list.length}</span></div>
              {g.list.map((m) => {
                const rc = m.roles.map(roleById).filter((r): r is api.Role => Boolean(r?.color)).sort((x, y) => y.rank - x.rank)[0]?.color
                const css = styleOf(m, rc)
                return (
                  <button key={m.id} className={'member' + (m.status === 'offline' ? ' off' : '')} onClick={() => setOpenMember(m.id)}>
                    <Avatar url={m.avatar_url} name={m.username} status={m.status} size={34} frame={m.frame} />
                    <span style={{ minWidth: 0 }}>
                      <span className={'ellipsis ' + (fxClass(m.name_fx) ?? '')} style={{ display: 'block', ...css }}>{api.displayName(m)}</span>
                      {m.title && <span className="title-tag" style={{ display: 'block', margin: 0 }}>{m.title}</span>}
                      {m.custom_status && <span className="muted ellipsis" style={{ display: 'block', fontSize: 12 }}>{m.custom_status.emoji} {m.custom_status.text}</span>}
                    </span>
                  </button>
                )
              })}
            </div>
          ))}
      </aside>

      <div className="mobnav">
        <button className={view === 'channels' ? '' : 'ghost'} onClick={() => setView('channels')}>Salons</button>
        <button className={view === 'main' ? '' : 'ghost'} onClick={() => setView('main')}>Chat{totalUnread > 0 && <span className="badge">{totalUnread}</span>}</button>
        <button className={view === 'members' ? '' : 'ghost'} onClick={() => setView('members')}>Membres</button>
      </div>

      {server && opened && (
        <MemberCard server={server} member={opened} meId={profile.id} onOpenDm={(id) => { setOpenMember(null); void openDmWith(id) }} onClose={() => setOpenMember(null)} onChanged={async () => { await refreshServers(); await refreshMembers() }} />
      )}
      {server && settings && (
        <ServerSettings
          server={server} members={members} meId={profile.id}
          onClose={() => setSettings(false)}
          onRefresh={async () => { await refreshServers(); await refreshMembers() }}
          onDeleted={() => { setSettings(false); void refreshServers() }}
        />
      )}
      {modal && (
        <ServerModal
          onClose={() => setModal(false)}
          onDone={(s) => {
            setModal(false)
            setSelId(s.id)
            setChanId(null)
            setView('channels')
            void refreshServers()
          }}
        />
      )}
    </div>
  )
}

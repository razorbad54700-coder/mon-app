import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from '../lib/api'
import { useAuth } from '../lib/auth'
import Avatar from '../components/Avatar'
import ServerModal from '../components/ServerModal'
import ChatView from '../components/ChatView'
import VoiceRoom, { ScreenPicker, desktop } from '../components/VoiceRoom'
import BoostModal from '../components/BoostModal'
import EventsModal from '../components/EventsModal'
import InviteVoiceModal from '../components/InviteVoiceModal'
import { askText, askConfirm } from '../lib/dialog'
import ServerSettings from '../components/ServerSettings'
import MemberCard from '../components/MemberCard'
import FriendsPage from '../components/FriendsPage'
import { getPrefs } from '../lib/prefs'
import { playMessageSound, playUi } from '../lib/sounds'
import { subscribe } from '../lib/events'
import { canShareScreen, joinVoice, leaveVoice, setStreamName, startScreen, stopScreen, toggleCamera, toggleDeafen, toggleMute, useVoice } from '../lib/voice'
import { STATUSES, fxClass, gradientCss, statusLabel, styleOf } from '../lib/nameStyle'
import Icon from '../components/Icon'
import FounderArrival from '../components/FounderArrival'
import DesktopBridge from '../components/DesktopBridge'
import UpdateBar from '../components/UpdateBar'
import { GearButton, HeadsetIcon, MicIcon } from '../components/AnimIcons'
import SignalBars from '../components/SignalBars'
import QuickSwitcher from '../components/QuickSwitcher'
import { McWidget, Welcome } from '../components/Social'
import WhatsNew from '../components/WhatsNew'
import { copyText } from '../lib/clipboard'
import { IncomingCall, DmCallPanel } from '../components/DmCall'
import { checkPendingCalls, initDmCall, startDmCall, syncWithVoice, useDmCall } from '../lib/dmcall'
import { addAccount, listAccounts, switchTo } from '../lib/accounts'

type View = 'channels' | 'main' | 'members'
const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Erreur')

// Chronomètre vert d'un salon vocal (se met à jour tout seul, sans refaire toute la page)
function ChanTimer({ since }: { since: number }) {
  const [, setN] = useState(0)
  useEffect(() => { const t = setInterval(() => setN((n) => n + 1), 1000); return () => clearInterval(t) }, [])
  const sec = Math.max(0, Math.floor((Date.now() - since) / 1000))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const pad = (n: number) => String(n).padStart(2, '0')
  return <span className="chan-timer">{h > 0 ? `${h}:${pad(m)}` : `${m}`}:{pad(sec % 60)}</span>
}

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
  const [dmId, setDmId] = useState<string | null>(null)
  const [pings, setPings] = useState<Record<string, number>>({})
  const [pending, setPending] = useState(0)
  const [menu, setMenu] = useState(false)
  const [pop, setPop] = useState(false)
  const [arrival, setArrival] = useState<{ server: string; who: string; welcome?: boolean; k: number } | null>(null)
  const [closed, setClosed] = useState<Record<string, boolean>>({})
  const [boostOpen, setBoostOpen] = useState(false)
  const [eventsOpen, setEventsOpen] = useState(false)
  const [serversLoaded, setServersLoaded] = useState(false)
  const [welcomeDone, setWelcomeDone] = useState(false)
  const [inviteFor, setInviteFor] = useState<string | null>(null)
  const [voiceChat, setVoiceChat] = useState<string | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [invite, setInvite] = useState<{ id: string; from: api.User; serverName: string; channelName: string; founder: boolean } | null>(null)
  const [newPrivate, setNewPrivate] = useState(false)
  const [quick, setQuick] = useState(false)

  const server = selId === '__home' ? null : servers.find((s) => s.id === selId) ?? servers[0] ?? null

  // Arrivée du fondateur : jamais automatique. Le bouton 👑 « Annoncer mon arrivée » la déclenche chez tous les connectés
  // (le serveur la diffuse, le fondateur la voit aussi : même chemin pour tout le monde).
  const [announcing, setAnnouncing] = useState(false)
  const announceArrival = useCallback(async () => {
    if (announcing) return
    setAnnouncing(true)
    try { await api.founderAnnounce(server?.id) } catch { /* hors ligne : rien à faire */ }
    setTimeout(() => setAnnouncing(false), 5000)
  }, [announcing, server?.id])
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
  // Raccourcis clavier : Ctrl+K (aller à…), Alt+↑/↓ (salon précédent / suivant), Échap (ferme le sélecteur)
  const nav = useRef({ server: server, channel: channel })
  nav.current = { server, channel }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); setQuick((q) => !q); return }
      if (e.altKey && !e.ctrlKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        const { server: sv, channel: ch } = nav.current
        if (!sv || !ch) return
        const list = sv.channels
        const idx = list.findIndex((c) => c.id === ch.id)
        const next = list[idx + (e.key === 'ArrowDown' ? 1 : -1)]
        if (next) { e.preventDefault(); setChanId(next.id); setView('main'); setUnread((u) => ({ ...u, [next.id]: 0 })); setPings((u) => ({ ...u, [next.id]: 0 })) }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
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
  // ----- Appels privés -----
  const dmCall = useDmCall()
  useEffect(() => { if (profile) { initDmCall(profile.id); void checkPendingCalls() } }, [profile?.id])
  useEffect(() => { syncWithVoice(v.channelId) }, [v.channelId])
  useEffect(() => {
    if (dmCall.incoming && document.hidden) notify(`📞 ${dmCall.incoming.from.username} t'appelle`, 'Appel privé sur MonApp')
  }, [dmCall.incoming?.dmId])
  useEffect(() => {
    const e = dmCall.ended
    if (!e) return
    const who = dms.find((d) => d.id === e.dmId)?.peer.username ?? 'Ton ami'
    const text = e.reason === 'declined' ? (e.byMe ? null : `${who} a refusé l'appel.`) : e.reason === 'missed' ? `Pas de réponse de ${who}.` : e.reason === 'cancelled' ? (e.byMe ? null : `Appel manqué de ${who}.`) : e.byMe ? null : `${who} a raccroché.`
    if (text) { setToast(text); setTimeout(() => setToast(null), 5000) }
  }, [dmCall.ended?.k])
  useEffect(() => { if (dmCall.error) { setToast(dmCall.error); setTimeout(() => setToast(null), 6000) } }, [dmCall.error])
  const screenToggle = () => (v.screen ? stopScreen() : desktop() ? setPickerOpen(true) : void startScreen())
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
      setServersLoaded(true)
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
  // Android : inscrit ce téléphone aux notifications (ne fait rien ailleurs)
  useEffect(() => { void import('../lib/push').then((m) => m.startPush()) }, [])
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
        setArrival({ server: data.serverName, who: data.username, k: Date.now() })
      } else if (type === 'voice_invite') {
        playUi('invite')
        setInvite({ id: data.id, from: data.from, serverName: data.serverName, channelName: data.channelName, founder: Boolean(data.founder) })
      } else if (type === 'voice_move') {
        void latest.current.refreshServers().then(() => { setSelId(data.serverId); setChanId(data.channelId); setView('main'); void joinVoice(data.channelId, open.current.me ?? '') })
        setToast(`👑 ${data.by} t'a emmené dans son salon`)
        setTimeout(() => setToast(null), 5000)
      } else if (type === 'reminder') {
        playUi('invite')
        notify('⏰ Rappel', data.text)
        setToast(`⏰ Rappel : ${data.text}`)
        setTimeout(() => setToast(null), 12000)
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

  // Jeu en cours : détecté automatiquement dans l'appli PC (Windows), ou choisi à la main
  const actRef = useRef<string | null>(null)
  const prevStatus = useRef<api.Status | null>(null) // statut d'avant le « Ne pas déranger » automatique
  const updateRef = useRef(update)
  updateRef.current = update
  useEffect(() => {
    const d = (window as unknown as { monappDesktop?: { detectGame?: () => Promise<string | null> } }).monappDesktop
    if (!d?.detectGame) return
    let stop = false
    const run = async () => {
      try {
        const g = await d.detectGame!()
        if (stop || g === actRef.current) return
        actRef.current = g
        await api.setActivity(g, true)
        if (getPrefs().autoDnd) {
          if (g && open.current.status !== 'dnd') { prevStatus.current = open.current.status as api.Status; await updateRef.current({ status: 'dnd' }) }
          else if (!g && prevStatus.current) { const back = prevStatus.current; prevStatus.current = null; await updateRef.current({ status: back }) }
        }
      } catch { /* ignoré */ }
    }
    void run()
    const t = setInterval(() => void run(), 20000)
    return () => { stop = true; clearInterval(t) }
  }, [])

  async function answerInvite(accept: boolean) {
    const inv = invite
    if (!inv) return
    setInvite(null)
    try {
      const r = await api.answerVoiceInvite(inv.id, accept)
      if (accept && r) {
        await refreshServers()
        setSelId(r.serverId)
        setChanId(r.channelId)
        setView('main')
        await joinVoice(r.channelId, profile?.id ?? '')
      }
    } catch (e) { setError(errMsg(e)) }
  }
  async function pickGame() {
    const g = await askText('À quoi tu joues ?', profile?.activity?.name ?? '', { label: 'Ça s’affiche à côté de ton pseudo. Laisse vide pour effacer.' })
    if (g === null) return
    try { await api.setActivity(g.trim() || null) ; await refreshServers(); await refreshMembers() } catch (e) { setError(errMsg(e)) }
  }

  if (!profile) return null

  function copyFullInvite() {
    if (!server?.invite) return
    const addr = pub.url ?? api.getServerAddress()
    const text = `Rejoins mon serveur « ${server.name} » sur MonApp !\nAdresse du serveur : ${addr}\nCode d'invitation : ${server.invite}\n` + (pub.web ? "Tu peux ouvrir l'adresse directement dans ton navigateur, ou utiliser l'appli." : "Utilise l'appli MonApp et tape cette adresse.")
    void copyText(text).then((ok) => {
      if (ok) { setToast('Invitation complète copiée : colle-la dans un message à ton ami'); setTimeout(() => setToast(null), 4000) }
      else window.prompt("La copie automatique est bloquée. Copie ce texte (Ctrl+C) et envoie-le à ton ami :", text)
    })
  }
  function copyInvite() {
    if (!server?.invite) return
    const code = server.invite
    void copyText(code).then((ok) => {
      if (ok) { setCopied(true); setTimeout(() => setCopied(false), 1500) }
      else window.prompt("Copie le code d'invitation (Ctrl+C) :", code)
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
  const callDm = v.channelId ? dms.find((d) => d.id === v.channelId) ?? null : null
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
        {profile.founder && (
          <>
            <Link to="/admin" className="rail-btn admin-btn" title="Panneau Fondateur · Mode Dieu" aria-label="Ouvrir le panneau d’administration">
              <span aria-hidden="true">👑</span>
            </Link>
            <button className={'rail-btn arrival-btn' + (announcing ? ' busy' : '')} disabled={announcing} title="Annoncer mon arrivée (animation 3D visible par tous les connectés)" aria-label="Annoncer mon arrivée à tous les connectés" onClick={() => void announceArrival()}>
              <span aria-hidden="true">✨</span>
            </button>
          </>
        )}
        <div className="rail-sep" />
        {servers.map((s) => (
          <button
            key={s.id}
            className={'rail-btn' + (s.id === server?.id ? ' active' : '') + ((s.boost?.level ?? 0) >= 2 ? ' boosted' : '')}
            title={s.name}
            onClick={() => { setSelId(s.id); setChanId(null); setView('channels'); setOpenMember(null); setMenu(false) }}
          >
            {s.icon_url ? <img src={s.icon_url} alt={s.name} className="rail-icon" /> : [...s.name][0]?.toUpperCase()}
            {(s.boost?.level ?? 0) > 0 && <span className={'rail-boost l' + s.boost?.level} title={`Niveau ${s.boost?.level}`}><Icon name="rocket" size={10} /></span>}
            {s.channels.some((c) => unread[c.id] > 0) && s.id !== server?.id && <span className="badge">•</span>}
          </button>
        ))}
        <button className="rail-btn add" title="Créer ou rejoindre un serveur" onClick={() => setModal(true)}><Icon name="plus" size={24} /></button>
      </nav>

      {/* Salons */}
      <aside className="chanpanel">
        {server ? (
          <>
            <button className={'panel-head' + ((server.boost?.level ?? 0) >= 3 ? ' shine' : '')} style={headBg} onClick={() => setMenu((x) => !x)}>
              <span className="ellipsis">{server.name}</span>
              {(server.boost?.level ?? 0) > 0 && <span className="level-pill"><Icon name="rocket" size={11} /> {server.boost?.level}</span>}
              <span style={{ flex: 1 }} />
              {server.invite && <span className="head-ico" title="Inviter des gens" onClick={(e) => { e.stopPropagation(); copyFullInvite() }}><Icon name="userplus" size={18} /></span>}
              <Icon name={menu ? 'x' : 'chevron'} size={18} />
            </button>
            {menu && (
              <div className="menu" onClick={() => setMenu(false)}>
                {server.invite && <button onClick={copyFullInvite}>Copier l&apos;invitation complète (adresse + code) <Icon name="copy" size={16} /></button>}
                {server.invite && <button onClick={copyInvite}>{copied ? 'Code copié !' : "Copier le code d'invitation"} <Icon name="copy" size={16} /></button>}
                {canSettings && <button onClick={() => setSettings(true)}>Paramètres du serveur{(server.reportsOpen ?? 0) > 0 ? ` (${server.reportsOpen} signalement${(server.reportsOpen ?? 0) > 1 ? 's' : ''})` : ''} <Icon name="gear" size={16} /></button>}
                {perms.manage_channels && <button onClick={() => setNewChannel('')}>Créer un salon <Icon name="plus" size={16} /></button>}
                {perms.manage_server && <button onClick={() => void act(() => api.resetInvite(server.id))}>Nouveau code d&apos;invitation <Icon name="refresh" size={16} /></button>}
                {!server.isOwner && <><div className="sep" /><button className="red" onClick={() => { void (async () => { if ((await askConfirm(`Quitter « ${server.name} » ?`))) void act(() => api.leaveServer(server.id)) })()}}>Quitter le serveur <Icon name="logout" size={16} /></button></>}
              </div>
            )}
            <div className="panel-scroll">
              <button className="nav-item" onClick={() => setEventsOpen(true)}><Icon name="calendar" size={20} /> Événements</button>
              <button className="nav-item" onClick={() => setBoostOpen(true)}><Icon name="rocket" size={20} /> Boosts de serveur</button>
              <div className="nav-sep" />
              <McWidget serverId={server.id} />
              {(server.description || server.settings?.motto) && <div className="panel-desc muted">{server.settings?.motto || server.description}</div>}
              {newChannel !== null && (
                <form
                  className="row"
                  style={{ margin: '6px 0' }}
                  onSubmit={(e) => {
                    e.preventDefault()
                    void act(() => api.createChannel(server.id, newChannel, newChannelType, '', newPrivate && profile.founder ? { private: true } : {}))
                    setNewChannel(null)
                    setNewPrivate(false)
                  }}
                >
                  <input value={newChannel} onChange={(e) => setNewChannel(e.target.value)} placeholder="nom-du-salon" maxLength={32} autoFocus />
                  <select style={{ width: 'auto' }} value={newChannelType} onChange={(e) => setNewChannelType(e.target.value as 'text' | 'voice')}>
                    <option value="text">Texte</option>
                    <option value="voice">Vocal</option>
                  </select>
                  {profile.founder && <label className="perm" style={{ margin: 0 }} title="Salon privé : invisible pour tous, sauf les personnes que tu emmènes"><input type="checkbox" checked={newPrivate} onChange={(e) => setNewPrivate(e.target.checked)} /><span>👑 privé</span></label>}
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
                        <div className={'channel' + (c.id === channel?.id ? ' active' : '') + (c.type === 'voice' && (server.voice?.[c.id]?.length ?? 0) > 0 ? ' live' : '') + (c.private ? ' private' : '')}>
                          <button className={'chan-name' + (unread[c.id] > 0 && c.id !== channel?.id ? ' unread' : '')} onClick={() => { setChanId(c.id); setView('main'); clearChan(c.id) }}>
                            <Icon name={c.type === 'voice' ? ((server.voice?.[c.id]?.length ?? 0) > 0 ? 'volumehigh' : 'speaker') : c.readonly ? 'megaphone' : (c.private || c.roles?.length ? 'lock' : 'hash')} size={18} />
                            <span className="ellipsis" style={{ flex: 1 }}>{c.name}</span>
                            {c.type === 'voice' && server.voiceSince?.[c.id] && <ChanTimer since={server.voiceSince[c.id]} />}
                            {pings[c.id] > 0 && c.id !== channel?.id ? <span className="badge">@{pings[c.id]}</span> : unread[c.id] > 0 && c.id !== channel?.id && <span className="dotbadge" />}
                          </button>
                          <span className="chan-actions">
                            {c.type === 'voice' && <button className="iconbtn" title="Discussion du salon vocal" onClick={() => { setChanId(c.id); setVoiceChat(c.id); setView('main') }}><Icon name="message" size={15} /></button>}
                            {(c.type === 'voice' || server.invite) && <button className="iconbtn" title="Inviter" onClick={() => (c.type === 'voice' ? setInviteFor(c.id) : copyFullInvite())}><Icon name="userplus" size={15} /></button>}
                            {canSettings && <button className="iconbtn" title="Paramètres" onClick={() => setSettings(true)}><Icon name="gear" size={15} /></button>}
                          </span>
                        </div>
                        {c.type === 'voice' && (c.status || (server.voice?.[c.id]?.length ?? 0) > 0) && (
                          <button className="chan-status" onClick={async () => { const t = await askText('Statut du salon', c.status ?? '', { label: 'Ex. « On joue à Roblox ». Il disparaît quand le salon se vide.' }); if (t !== null) void api.setVoiceStatus(c.id, t).then(refreshServers).catch((e) => setError(errMsg(e))) }}>
                            {c.status || 'Définir un statut de salon'} <Icon name="edit" size={11} />
                          </button>
                        )}
                        {c.type === 'voice' &&
                          (server.voice?.[c.id] ?? []).map((p) => {
                            const m = members.find((x) => x.id === p.userId)
                            return (
                              <div key={p.userId} className={'voice-user' + (v.speaking.includes(p.userId) ? ' speaking' : '')}>
                                <Avatar url={m?.avatar_url ?? null} name={m?.username ?? '?'} size={24} />
                                <span className="ellipsis" style={{ flex: 1 }}>{m ? api.displayName(m) : '…'}</span>
                                {p.screen && <span className="live-pill">EN DIRECT</span>}
                                {p.deafened ? <Icon name="headphonesoff" size={14} /> : p.muted ? <Icon name="micoff" size={14} /> : null}
                                {p.camera && <Icon name="camera" size={14} />}{p.recording && <Icon name="record" size={14} />}
                                {m?.activity?.name && <span className="vu-game" title={`Joue à ${m.activity.name}`}><Icon name="gamepad" size={14} /></span>}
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
              <Link to="/classement"><button className="dm-item" style={{ width: '100%' }}><span style={{ width: 22, textAlign: 'center' }}>🏆</span> Classements</button></Link>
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

        {/* Panneau d'appel (comme Discord) */}
        {v.channelId && (
          <div className="callbar">
            {v.screen && v.streamName && (
              <div className="call-app"><span className="ellipsis">{v.streamName}</span><button className="iconbtn" title="Arrêter le stream" onClick={stopScreen}><Icon name="screen" size={16} /></button></div>
            )}
            <div className="call-top">
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="state"><SignalBars ping={v.ping} loss={v.loss} size={14} /> {callDm ? 'Appel privé' : 'Voix connectée'}</div>
                <button className="sub ellipsis call-link" onClick={() => { if (callDm) { setSelId('__home'); setDmId(callDm.id); setView('main') } else if (callServer) { setSelId(callServer.id); setChanId(v.channelId); setView('main') } }} title={callDm ? "Revenir à l'appel" : 'Revenir au salon vocal'}>{callDm ? api.displayName(callDm.peer) : <>{callChan?.name ?? '…'}{callServer ? ` / ${callServer.name}` : ''}</>}</button>
              </div>
              <button className="iconbtn" title="Quitter le vocal" onClick={() => void leaveVoice()}><Icon name="phoneoff" size={18} /></button>
            </div>
            <div className="call-btns">
              <button title={v.camera ? 'Éteindre la caméra' : 'Allumer la caméra'} className={v.camera ? 'on' : ''} onClick={() => void toggleCamera()}><Icon name="camera" size={18} /></button>
              <button title={v.screen ? 'Arrêter le partage' : 'Partager ton écran'} className={v.screen ? 'on green' : ''} disabled={!canShareScreen() && !desktop()} onClick={() => (v.screen ? stopScreen() : desktop() ? setPickerOpen(true) : void startScreen())}><Icon name="screen" size={18} /></button>
              {!callDm && <button title="Soundboard et clips" onClick={() => { if (callServer) { setSelId(callServer.id); setChanId(v.channelId); setView('main') } }}><Icon name="volume" size={18} /></button>}
              {!callDm && <button title="Inviter dans le salon" onClick={() => v.channelId && setInviteFor(v.channelId)}><Icon name="userplus" size={18} /></button>}
            </div>
          </div>
        )}

        {/* Panneau utilisateur (en bas, comme Discord) */}
        <div className="userbar">
          <button className="who" onClick={() => setPop((x) => !x)} title="Mon profil et mon statut">
            <Avatar url={profile.avatar_url} name={profile.username} status={profile.status} size={34} frame={profile.frame} />
            <span style={{ minWidth: 0 }}>
              <div className={'name ellipsis ' + (fxClass(profile.name_fx) ?? '')} style={styleOf(profile)}>{profile.username}</div>
              <div className="sub ellipsis">{profile.activity?.name ? <><Icon name="gamepad" size={12} /> {profile.activity.name}</> : profile.custom_status ? `${profile.custom_status.emoji} ${profile.custom_status.text}` : statusLabel(profile.status)}</div>
            </span>
          </button>
          <button className={'iconbtn' + (v.muted ? ' on' : '')} title={v.muted ? 'Réactiver le micro' : 'Couper le micro'} onClick={toggleMute} disabled={!v.channelId}><MicIcon muted={v.muted} size={20} /></button>
          <button className={'iconbtn' + (v.deafened ? ' on' : '')} title={v.deafened ? 'Réactiver le son' : 'Couper le son'} onClick={toggleDeafen} disabled={!v.channelId}><HeadsetIcon deafened={v.deafened} size={20} /></button>
          <GearButton size={20} />
          {pop && (
            <div className="popover" onClick={() => setPop(false)}>
              {STATUSES.filter((s) => s.id !== 'offline').map((s) => (
                <button key={s.id} onClick={() => void update({ status: s.id as api.Status })}>
                  <span className="stat-dot" style={{ background: s.color }} /> {s.label} {profile.status === s.id && <Icon name="check" size={14} />}
                </button>
              ))}
              <div className="sep" />
              <button onClick={() => void pickGame()}><Icon name="gamepad" size={16} /> {profile.activity?.name ? `Joue à ${profile.activity.name} (changer)` : 'Définir mon jeu en cours'}</button>
              <Link to="/profile"><button><Icon name="gear" size={16} /> Mon profil</button></Link>
              <Link to="/boutique"><button><Icon name="coin" size={16} /> Boutique</button></Link>
              <Link to="/classement"><button>🏆 Classements</button></Link>
              {profile.founder && <Link to="/admin"><button className="gold">👑 Panneau fondateur</button></Link>}
              <div className="sep" />
              {listAccounts().filter((a) => a.username !== profile.username || a.server !== api.getServerAddress()).map((a) => (
                <button key={a.server + a.username} onClick={() => switchTo(a)} title={a.server}>🔁 Passer sur {a.username}</button>
              ))}
              <button onClick={() => { void (async () => { if ((await askConfirm('Ajouter un autre compte ? Ta session actuelle reste enregistrée.'))) addAccount() })()}}>➕ Ajouter un compte</button>
              <button onClick={() => void logout()}><Icon name="logout" size={16} /> Déconnexion</button>
            </div>
          )}
        </div>
      </aside>

      {/* Zone principale */}
      <main className="chat">
        <DesktopBridge members={members} />
        <IncomingCall onOpen={(id) => { setSelId('__home'); setDmId(id); setView('main'); void refreshDms() }} />
        {arrival && <FounderArrival key={arrival.k} server={arrival.server} who={arrival.who} welcome={arrival.welcome} onDone={() => setArrival(null)} />}
        {toast && <div className="toast" onClick={() => setToast(null)}>{toast}</div>}
        <UpdateBar upd={upd} top={toast ? 44 : 0} />
        {error && <div className="banner">{error}</div>}
        {homeMode ? (
          activeDm ? (
            <>
              <DmCallPanel dm={activeDm} me={profile} onScreen={screenToggle} />
              <ChatView key={activeDm.id} server={dmServer} channel={{ id: activeDm.id, name: activeDm.peer.username, type: 'text', topic: '', slowmode: 0, readonly: false }} me={profile} members={dmMembers} dm={activeDm.peer} onChanged={() => void refreshDms()} onCall={v.channelId === activeDm.id || dmCall.ringing ? undefined : () => void startDmCall(activeDm.id)} />
            </>
          ) : (
            <FriendsPage onOpenDm={(id) => void openDmWith(id)} />
          )
        ) : server && channel ? (
          channel.type === 'voice' ? (
            <VoiceRoom key={channel.id} server={server} channel={channel} me={profile} members={members} onChanged={() => void refreshServers()} startChat={voiceChat === channel.id} />
          ) : (
            <ChatView key={channel.id} server={server} channel={channel} me={profile} members={members} onChanged={() => void refreshServers()} onJump={(cid) => { setChanId(cid); clearChan(cid) }}
              onAction={(a) => { if (a === 'invite') copyFullInvite(); else if (a === 'icon') setSettings(true); else if (a === 'boost') setBoostOpen(true); else { setNewChannelType('voice'); setNewChannel('') } }} />
          )
        ) : (
          <div className="chat-body">
            <h2>Bienvenue sur MonApp</h2>
            <p className="muted">Choisis un serveur à gauche, ou crées-en un avec le bouton +.</p>
            <div className="row" style={{ marginTop: 12 }}>
              <button onClick={() => setModal(true)}>Créer / rejoindre un serveur</button>
              <Link to="/boutique"><button className="ghost">Boutique</button></Link>
              <Link to="/classement"><button className="ghost">Classements</button></Link>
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
                      <span className={'ellipsis ' + (fxClass(m.name_fx) ?? '')} style={{ display: 'block', ...css }}>{api.displayName(m)}{m.founder && <span className="crown" title="Fondateur"> 👑</span>}</span>
                      {m.title && <span className="title-tag" data-r={m.title_rarity ?? undefined} style={{ display: 'block', margin: 0 }}>{m.title}</span>}
                      {m.activity?.name ? <span className="muted ellipsis activity" style={{ display: 'block', fontSize: 12 }}><Icon name="gamepad" size={12} /> {m.activity.name}</span> : m.custom_status && <span className="muted ellipsis" style={{ display: 'block', fontSize: 12 }}>{m.custom_status.emoji} {m.custom_status.text}</span>}
                    </span>
                  </button>
                )
              })}
            </div>
          ))}
      </aside>

      <div className="mobnav">
        <button className={view === 'channels' ? 'on' : ''} aria-current={view === 'channels' ? 'page' : undefined} onClick={() => setView('channels')}>Salons</button>
        <button className={view === 'main' ? 'on' : ''} aria-current={view === 'main' ? 'page' : undefined} onClick={() => setView('main')}>Chat{totalUnread > 0 && <span className="badge">{totalUnread}</span>}</button>
        <button className={view === 'members' ? 'on' : ''} aria-current={view === 'members' ? 'page' : undefined} onClick={() => setView('members')}>Membres</button>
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
      {boostOpen && server && <BoostModal server={server} me={profile} onClose={() => setBoostOpen(false)} onChanged={() => void refreshServers()} />}
      {serversLoaded && !welcomeDone && profile && Date.now() - profile.created < 7 * 864e5 && !(() => { try { return localStorage.getItem('welcome:' + profile.id) } catch { return '1' } })() && (
        <Welcome userId={profile.id} hasServer={servers.length > 0} hasFriend={false} onClose={() => setWelcomeDone(true)} />
      )}
      {serversLoaded && profile && <WhatsNew blocked={Date.now() - profile.created < 7 * 864e5 && !welcomeDone && !(() => { try { return localStorage.getItem('welcome:' + profile.id) } catch { return '1' } })()} />}
      {eventsOpen && server && <EventsModal server={server} me={profile} onClose={() => setEventsOpen(false)} />}
      {inviteFor && server && server.channels.find((c) => c.id === inviteFor) && (
        <InviteVoiceModal server={server} channel={server.channels.find((c) => c.id === inviteFor) as api.Channel} me={profile} members={members} inVoice={(server.voice?.[inviteFor] ?? []).map((p) => p.userId)} onClose={() => setInviteFor(null)} />
      )}
      {pickerOpen && <ScreenPicker onClose={() => setPickerOpen(false)} onPick={async (id, name) => { await desktop()?.setSource(id); setStreamName(name); setPickerOpen(false); void startScreen() }} />}
      {invite && (
        <div className="invite-toast">
          <Avatar url={invite.from.avatar_url} name={invite.from.username} size={42} frame={invite.from.frame} />
          <div className="grow">
            <b>{invite.founder ? '👑 ' : ''}{api.displayName(invite.from)}</b> t’invite dans <b>🔊 {invite.channelName}</b>
            <div className="muted small">{invite.serverName}</div>
          </div>
          <button className="small" onClick={() => void answerInvite(true)}>Rejoindre</button>
          <button className="small ghost" onClick={() => void answerInvite(false)}>Refuser</button>
        </div>
      )}
      {quick && (
        <QuickSwitcher
          servers={servers} dms={dms} currentServerId={server?.id ?? null}
          onServer={(id) => { setSelId(id); setChanId(null); setView('channels'); setOpenMember(null) }}
          onChannel={(sid, cid) => { setSelId(sid); setChanId(cid); setView('main'); setOpenMember(null); setUnread((u) => ({ ...u, [cid]: 0 })); setPings((u) => ({ ...u, [cid]: 0 })) }}
          onDm={(id) => { setSelId('__home'); setDmId(id); setView('main'); setOpenMember(null); void api.markDmRead(id).then(refreshDms) }}
          onClose={() => setQuick(false)}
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

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as api from '../lib/api'
import Avatar from './Avatar'
import ChatView from './ChatView'
import ContextMenu, { type MenuItem } from './ContextMenu'
import InviteVoiceModal from './InviteVoiceModal'
import { fxClass, styleOf } from '../lib/nameStyle'
import Icon from './Icon'
import { HeadsetIcon, MicIcon } from './AnimIcons'
import { SCREEN_PRESETS, setPrefs, usePrefs } from '../lib/prefs'
import { canShareScreen, discardClip, joinVoice, leaveVoice, setScreenQuality, setStreamName, saveReplay, setUserVolume, startClip, startScreen, stopClip, stopScreen, toggleCamera, toggleDeafen, toggleMute, toggleScreenAudio, useVoice } from '../lib/voice'
import { BUILTIN } from '../lib/sounds'
import Arcade from './arcade/Arcade'
import Watch from './Watch'
import { subscribe } from '../lib/events'
import { useArcade } from '../lib/arcade'

type Desktop = {
  getSources: () => Promise<{ id: string; name: string; thumb: string }[]>
  setSource: (id: string) => Promise<void>
}
export const desktop = (): Desktop | undefined => (window as unknown as { monappDesktop?: Desktop }).monappDesktop

// Affiche une vidéo (le son est géré séparément, donc toujours coupé ici)
function Video({ stream, mirror, reg }: { stream: MediaStream; mirror?: boolean; reg?: (el: HTMLVideoElement | null) => void }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const el = ref.current
    if (el && el.srcObject !== stream) {
      el.srcObject = stream
      void el.play().catch(() => {})
    }
  }, [stream])
  return <video ref={(el) => { ref.current = el; reg?.(el) }} className={'tile-video' + (mirror ? ' mirror' : '')} autoPlay playsInline muted />
}

export function ScreenPicker({ onPick, onClose }: { onPick: (id: string, name: string) => void; onClose: () => void }) {
  const [items, setItems] = useState<{ id: string; name: string; thumb: string }[] | null>(null)
  useEffect(() => {
    void desktop()?.getSources().then(setItems)
  }, [])
  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()}>
        <h3 style={{ marginTop: 0 }}>Quoi partager ?</h3>
        {!items && <p className="muted">Recherche des écrans…</p>}
        <div className="sources">
          {items?.map((i) => (
            <button key={i.id} className="source ghost" onClick={() => onPick(i.id, i.name)}>
              <img src={i.thumb} alt="" />
              <span className="ellipsis">{i.name}</span>
            </button>
          ))}
        </div>
        <details className="border-tip">
          <summary>Un cadre jaune apparaît autour de la fenêtre partagée ?</summary>
          <p>Ce cadre est dessiné par Windows lui-même, pas par MonApp. L’appli demande déjà à Windows de ne pas l’afficher ; sur Windows 11 il disparaît si le réglage <b>Paramètres › Confidentialité et sécurité › Bordures de capture d’écran</b> (ou « Capture d’écran ») est désactivé pour MonApp. Sinon, partage l’<b>écran entier</b> : il n’y a alors aucun cadre.</p>
        </details>
        <button className="full ghost" onClick={onClose}>Annuler</button>
      </div>
    </div>
  )
}

const REASONS = ['Image figée ou noire', 'Pas de son / son décalé', 'Contenu inapproprié', 'Autre problème']
function ReportModal({ name, onSend, onClose }: { name: string; onSend: (reason: string) => Promise<void>; onClose: () => void }) {
  const [reason, setReason] = useState(REASONS[0])
  const [more, setMore] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal sm">
        <h3 style={{ marginTop: 0 }}>Signaler un problème</h3>
        <p className="muted">Stream de {name}</p>
        {REASONS.map((r) => (
          <label key={r} className="perm"><input type="radio" checked={reason === r} onChange={() => setReason(r)} /><span>{r}</span></label>
        ))}
        <textarea rows={2} maxLength={200} placeholder="Un détail ? (facultatif)" value={more} onChange={(e) => setMore(e.target.value)} />
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
          <button className="ghost" onClick={onClose}>Annuler</button>
          <button disabled={busy} onClick={() => { setBusy(true); void onSend(more ? `${reason} — ${more}` : reason).finally(() => { setBusy(false); onClose() }) }}>Envoyer</button>
        </div>
      </div>
    </div>
  )
}

// Couleur de fond d'une tuile « personne » : celle de sa bannière, sinon une teinte stable
function tint(m?: { id: string; banner_color?: string }) {
  if (m?.banner_color && m.banner_color !== '#5865f2' && m.banner_color !== '#7c5cff') return m.banner_color
  let h = 0
  for (const c of m?.id ?? 'x') h = (h * 31 + c.charCodeAt(0)) % 360
  return `hsl(${h} 55% 30%)`
}

type Tile = { key: string; kind: 'screen' | 'user'; userId: string; stream?: MediaStream | null }
const fmtTime = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

export default function VoiceRoom({ server, channel, me, members, onChanged, startChat }: {
  server: api.ServerInfo
  channel: api.Channel
  me: api.User
  members: api.Member[]
  onChanged?: () => void
  startChat?: boolean
}) {
  const v = useVoice()
  const prefs = usePrefs()
  const [watchOpen, setWatchOpen] = useState(false)
  const [picker, setPicker] = useState(false)
  const [board, setBoard] = useState(false)
  const [games, setGames] = useState(false)
  const arcade = useArcade(channel.id).session
  const [caption, setCaption] = useState('')
  const [target, setTarget] = useState('')
  const [clipMsg, setClipMsg] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [focus, setFocus] = useState<string | null>(null)
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null)
  const [report, setReport] = useState<{ userId: string; name: string } | null>(null)
  const [chat, setChat] = useState(Boolean(startChat))
  useEffect(() => { if (startChat) setChat(true) }, [startChat])
  const [invite, setInvite] = useState(false)
  const [paused, setPaused] = useState(false)
  const [, tick] = useState(0)
  const vids = useRef<Record<string, HTMLVideoElement | null>>({})
  const focusRef = useRef<HTMLDivElement>(null)
  const perms = server.perms
  const textChannels = server.channels.filter((c) => c.type === 'text')
  const inRoom = v.channelId === channel.id
  // quelqu'un lance une vidéo : le lecteur s'ouvre tout seul chez ceux qui sont dans le salon
  useEffect(() => {
    if (!inRoom) return
    return subscribe((type, data) => {
      const d = data as { channelId?: string; state?: unknown }
      if (type === 'watch' && d.channelId === channel.id && d.state) setWatchOpen(true)
    })
  }, [inRoom, channel.id])
  const list = inRoom ? v.participants : server.voice?.[channel.id] ?? []
  const since = server.voiceSince?.[channel.id]

  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t) }, [])

  const memberOf = useCallback((id: string) => (id === me.id ? me : members.find((x) => x.id === id)), [me, members])
  const tiles: Tile[] = useMemo(() => {
    const out: Tile[] = []
    for (const p of list) {
      const st = p.userId === me.id ? v.localScreen : v.screens[p.userId]
      if (p.screen && st) out.push({ key: 's:' + p.userId, kind: 'screen', userId: p.userId, stream: st })
    }
    for (const p of list) out.push({ key: 'u:' + p.userId, kind: 'user', userId: p.userId, stream: p.userId === me.id ? v.localStream : v.streams[p.userId] })
    return out
  }, [list, me.id, v.localScreen, v.screens, v.localStream, v.streams])
  const streams = tiles.filter((t) => t.kind === 'screen')
  const focusTile = focus ? tiles.find((t) => t.key === focus) : undefined
  useEffect(() => { if (focus && !focusTile) setFocus(null) }, [focus, focusTile])
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && !document.fullscreenElement && setFocus(null)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

  // Aperçu de mon propre partage : mis en pause quand l'appli n'est pas au premier plan (réglable)
  useEffect(() => {
    const el = vids.current['s:' + me.id]
    if (!prefs.pausePreview || !v.screen || !el) { setPaused(false); return }
    const upd = () => {
      const bg = document.hidden || !document.hasFocus()
      setPaused(bg)
      if (bg) el.pause()
      else void el.play().catch(() => undefined)
    }
    window.addEventListener('blur', upd)
    window.addEventListener('focus', upd)
    document.addEventListener('visibilitychange', upd)
    return () => {
      window.removeEventListener('blur', upd)
      window.removeEventListener('focus', upd)
      document.removeEventListener('visibilitychange', upd)
      void el.play().catch(() => undefined)
    }
  }, [prefs.pausePreview, v.screen, me.id, tiles.length])

  const nameOf = (id: string) => (id === me.id ? 'Toi' : memberOf(id) ? api.displayName(memberOf(id) as api.User) : '…')

  function popOut(key: string) {
    const el = vids.current[key]
    if (el && 'requestPictureInPicture' in el) void el.requestPictureInPicture().catch(() => setClipMsg("L'ouverture dans une fenêtre séparée n'est pas disponible ici."))
    else setClipMsg("L'ouverture dans une fenêtre séparée n'est pas disponible ici.")
  }
  function fullscreen() {
    const el = focusRef.current
    if (!el) return
    if (document.fullscreenElement) void document.exitFullscreen()
    else void el.requestFullscreen?.().catch(() => undefined)
  }

  // Clic droit sur une personne : volume perso (ne change que ce que TOI tu entends)
  function openUserMenu(e: React.MouseEvent, userId: string) {
    e.preventDefault()
    e.stopPropagation()
    if (userId === me.id) return
    const cur = prefs.userVolumes[userId] ?? 100
    const items: MenuItem[] = [
      { label: `Volume de ${nameOf(userId)} : ${cur} %`, icon: 'volume', disabled: true },
      ...[0, 25, 50, 75, 100].map((p) => ({ label: p === 0 ? 'Muet pour moi' : `${p} %`, radio: cur === p, onClick: () => setUserVolume(userId, p) } as MenuItem)),
    ]
    if (cur !== 100) items.push({ sep: true }, { label: 'Remettre à 100 %', onClick: () => setUserVolume(userId, 100) })
    setMenu({ x: e.clientX, y: e.clientY, items })
  }

  function openStreamMenu(e: React.MouseEvent, t: Tile) {
    e.preventDefault()
    e.stopPropagation()
    const mine = t.userId === me.id
    const items: MenuItem[] = []
    const isFocus = focus === t.key
    items.push(isFocus ? { label: 'Arrêter le plein écran', icon: 'exitfull', onClick: () => setFocus(null) } : { label: 'Mettre en plein écran', icon: 'fullscreen', onClick: () => setFocus(t.key) })
    if (streams.length > 1) {
      items.push({ label: 'Changer de stream', icon: 'swap', sub: streams.map((s) => ({ label: s.userId === me.id ? 'Ton écran' : `Écran de ${nameOf(s.userId)}`, radio: s.key === focus, onClick: () => setFocus(s.key) })) })
    }
    items.push({ sep: true })
    if (mine) {
      items.push({ label: 'Qualité du stream', icon: 'bolt', sub: Object.entries(SCREEN_PRESETS).map(([id, p]) => ({ label: p.label, radio: prefs.screenPreset === id, onClick: () => void setScreenQuality(id) })) })
      items.push({ label: 'Partager l’audio du stream', checked: v.screenAudio, onClick: () => toggleScreenAudio() })
    }
    items.push({ label: 'Ouvrir dans une fenêtre séparée', icon: 'popout', onClick: () => popOut(t.key) })
    items.push({
      label: 'Plus d’options',
      sub: [
        ...(mine ? [{ label: 'Mettre l’aperçu en pause quand l’appli est en arrière-plan', checked: prefs.pausePreview, onClick: () => setPrefs({ pausePreview: !prefs.pausePreview }) } as MenuItem] : [{ label: hidden.has(t.key) ? 'Regarder le stream' : 'Arrêter de regarder', onClick: () => setHidden((h) => { const n = new Set(h); if (n.has(t.key)) n.delete(t.key); else n.add(t.key); return n }) } as MenuItem]),
      ],
    })
    if (!mine) items.push({ label: 'Signaler un problème', icon: 'flag', danger: true, onClick: () => setReport({ userId: t.userId, name: nameOf(t.userId) }) })
    if (mine) { items.push({ sep: true }); items.push({ label: 'Arrêter le stream', icon: 'screen', danger: true, onClick: stopScreen }) }
    setMenu({ x: e.clientX, y: e.clientY, items })
  }

  function renderTile(t: Tile, mode: 'grid' | 'focus' | 'strip') {
    const p = list.find((x) => x.userId === t.userId)
    const m = memberOf(t.userId)
    const mine = t.userId === me.id
    const name = mine ? me.username : m?.username ?? '…'
    if (t.kind === 'screen') {
      const isHidden = hidden.has(t.key)
      return (
        <div key={t.key} className={'vtile screen ' + mode} onClick={() => focus !== t.key && setFocus(t.key)} onDoubleClick={() => setFocus(focus === t.key ? null : t.key)} onContextMenu={(e) => openStreamMenu(e, t)}>
          {isHidden ? (
            <div className="vhidden"><Icon name="eyeoff" size={28} /><span>Tu ne regardes pas ce stream</span><button className="small" onClick={(e) => { e.stopPropagation(); setHidden((h) => { const n = new Set(h); n.delete(t.key); return n }) }}>Regarder</button></div>
          ) : (
            <Video stream={t.stream as MediaStream} reg={(el) => { vids.current[t.key] = el }} />
          )}
          <span className="live-badge">EN DIRECT</span>
          {mine && paused && prefs.pausePreview && <span className="paused-badge">Aperçu en pause</span>}
          <div className="vtile-label"><Icon name="screen" size={13} /> {mine ? (v.streamName ?? 'Ton écran') : `Écran de ${nameOf(t.userId)}`}</div>
          {mode !== 'strip' && (
            <div className="vtile-actions" onClick={(e) => e.stopPropagation()}>
              <button className="roundbtn" title="Fenêtre séparée" onClick={() => popOut(t.key)}><Icon name="popout" size={16} /></button>
              {mode === 'focus' && <button className="roundbtn" title="Plein écran réel" onClick={fullscreen}><Icon name="fullscreen" size={16} /></button>}
              <button className="roundbtn" title="Options" onClick={(e) => openStreamMenu(e, t)}><Icon name="more" size={16} /></button>
            </div>
          )}
        </div>
      )
    }
    const speaking = v.speaking.includes(t.userId)
    return (
      <div key={t.key} onContextMenu={(e) => openUserMenu(e, t.userId)} className={'vtile user ' + mode + (speaking ? ' speaking' : '')} style={{ ['--tint' as string]: tint(m ? { id: m.id, banner_color: m.banner_color } : { id: t.userId }) }}>
        {inRoom && p?.camera && t.stream ? <Video stream={t.stream} mirror={mine} /> : <Avatar url={(mine ? me.avatar_url : m?.avatar_url) ?? null} name={name} size={mode === 'strip' ? 46 : mode === 'focus' ? 90 : 96} frame={mine ? me.frame : m?.frame} />}
        <div className="vtile-label">
          {p?.deafened ? <Icon name="headphonesoff" size={13} /> : p?.muted ? <Icon name="micoff" size={13} /> : null}
          {m?.founder && <span className="crown">👑</span>}
          <span className={fxClass(m?.name_fx)} style={m ? styleOf(m) : undefined}>{m ? api.displayName(m) : name}</span>
          {p?.recording && <Icon name="record" size={13} />}
        </div>
        {m?.activity?.name && mode === 'grid' && <div className="vtile-game"><Icon name="gamepad" size={12} /> {m.activity.name}</div>}
      </div>
    )
  }

  const others = focusTile ? tiles.filter((t) => t.key !== focusTile.key) : []
  const alone = list.length <= 1 && !streams.length
  return (
    <div className="chat-wrap voice">
      <div className="chat-head">
        <Icon name="speaker" size={22} /><span>{channel.name}</span>
        {channel.private && <span className="pill gold" title="Salon privé du fondateur">👑 privé</span>}
        {channel.status && <span className="muted ellipsis">· {channel.status}</span>}
        {since && list.length > 0 && <span className="timer">{fmtTime(Date.now() - since)}</span>}
        <span style={{ flex: 1 }} />
        {inRoom && <button className="iconbtn" title="Inviter dans le salon" onClick={() => setInvite(true)}><Icon name="userplus" size={20} /></button>}
        <button className={'iconbtn' + (chat ? ' sel' : '')} title="Discussion du salon vocal" onClick={() => setChat(!chat)}><Icon name="message" size={20} /></button>
      </div>
      {v.error && <div className="banner" onClick={() => { /* se ferme au prochain événement */ }}>{v.error}</div>}

      <div className="vroom">
        <div className="vmain">
          {inRoom && watchOpen && <Watch channelId={channel.id} onClose={() => setWatchOpen(false)} />}
          <div className="vstage">
            {list.length === 0 ? (
              <div className="vempty-wrap"><div className="muted" style={{ textAlign: 'center' }}><h2>Personne dans ce salon pour l’instant</h2>Clique sur « Rejoindre le vocal » pour commencer.</div></div>
            ) : focusTile ? (
              <>
                <div className="vfocus" ref={focusRef}>{renderTile(focusTile, 'focus')}</div>
                <div className="vstrip">{others.map((t) => <div key={t.key} className="vstrip-item" onClick={() => setFocus(t.key)}>{renderTile(t, 'strip')}</div>)}</div>
              </>
            ) : (
              <div className={'vgrid n' + Math.min(tiles.length + (alone ? 1 : 0), 9)}>
                {tiles.map((t) => renderTile(t, 'grid'))}
                {alone && (
                  <div className="vtile empty">
                    <svg viewBox="0 0 200 140" className="vart" aria-hidden="true">
                      <defs><linearGradient id="vg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#c86bff" /><stop offset="1" stopColor="#5b6bff" /></linearGradient></defs>
                      <ellipse cx="100" cy="120" rx="70" ry="9" fill="#0006" />
                      <rect x="52" y="44" width="96" height="60" rx="14" fill="url(#vg)" />
                      <circle cx="78" cy="74" r="10" fill="#fff3" /><path d="M72 74h12M78 68v12" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
                      <circle cx="120" cy="68" r="5" fill="#fff" /><circle cx="132" cy="80" r="5" fill="#ffd36b" />
                      <path d="m160 30 4 9 9 4-9 4-4 9-4-9-9-4 9-4Z" fill="#ffd36b" /><path d="m36 40 3 6 6 3-6 3-3 6-3-6-6-3 6-3Z" fill="#8ff" />
                    </svg>
                    <div className="vempty-btns">
                      {inRoom && <button className="ghost" onClick={() => setInvite(true)}><Icon name="userplus" size={16} /> Inviter dans le salon vocal</button>}
                      {inRoom && perms.screen_share && canShareScreen() && <button className="ghost" onClick={() => (desktop() ? setPicker(true) : void startScreen())}><Icon name="screen" size={16} /> Partager mon écran</button>}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {inRoom && board && (
            <div className="board">
              {[...BUILTIN.map((b) => ({ ...b })), ...server.sounds].map((x) => (
                <button key={x.id} className="ghost" onClick={() => void api.playSound(x.id).catch((e) => setClipMsg(e instanceof Error ? e.message : 'Erreur'))}>{x.emoji} {x.name}</button>
              ))}
            </div>
          )}
          {clipMsg && <div className="banner" onClick={() => setClipMsg(null)}>{clipMsg}</div>}
          <div className="voice-controls">
            {inRoom && <button className={'vbtn' + (watchOpen ? ' on' : '')} title="Regarder une vidéo ensemble" aria-label="Regarder une vidéo ensemble" onClick={() => setWatchOpen((x) => !x)}><span style={{ fontSize: 20 }}>📺</span></button>}
            <button className={'vbtn' + (arcade && arcade.phase !== 'over' ? ' on' : '')} title={arcade ? `Partie en cours : ${arcade.name}` : 'Salle de jeux'} aria-label="Salle de jeux" onClick={() => setGames(true)}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 11h4M8 9v4" /><circle cx="15.5" cy="10" r=".6" /><circle cx="17.5" cy="12" r=".6" /><path d="M17.3 5H6.7a4 4 0 0 0-3.9 3.2l-1 5.4A3 3 0 0 0 4.7 17c.9 0 1.7-.4 2.2-1.1L8 14.5h8l1.1 1.4c.5.7 1.3 1.1 2.2 1.1a3 3 0 0 0 2.9-3.4l-1-5.4A4 4 0 0 0 17.3 5Z" /></svg>
            </button>
            {!inRoom ? (
              <button className="vbtn join" disabled={v.connecting} onClick={() => void joinVoice(channel.id, me.id)}>
                <Icon name="speaker" size={20} /> {v.connecting ? 'Connexion…' : v.channelId ? 'Changer pour ce salon' : 'Rejoindre le vocal'}
              </button>
            ) : (
              <>
                <button className={'vbtn' + (v.muted ? ' off' : '')} title={v.muted ? 'Réactiver le micro' : 'Couper le micro'} onClick={toggleMute}><MicIcon muted={v.muted} size={22} /></button>
                <button className={'vbtn' + (v.deafened ? ' off' : '')} title={v.deafened ? 'Réactiver le son' : 'Couper le son (sourdine)'} onClick={toggleDeafen}><HeadsetIcon deafened={v.deafened} size={22} /></button>
                <button className={'vbtn' + (v.camera ? ' on' : '')} title={v.camera ? 'Éteindre la caméra' : 'Allumer la caméra'} onClick={() => void toggleCamera()}><Icon name="camera" size={22} /></button>
                {perms.screen_share && (
                  v.screen
                    ? <button className="vbtn on" title="Arrêter le partage d'écran" onClick={stopScreen}><Icon name="screen" size={22} /></button>
                    : <button className="vbtn" onClick={() => (desktop() ? setPicker(true) : void startScreen())} title="Partager ton écran ou une fenêtre"><Icon name="screen" size={22} /></button>
                )}
                {perms.create_clips && (
                  v.recording
                    ? <button className="vbtn rec" title="Arrêter le clip" onClick={stopClip}><Icon name="stop" size={20} /></button>
                    : <button className="vbtn" title="Clip : enregistre jusqu'à 60 s de ton écran (ou caméra) + les voix" onClick={startClip}><Icon name="record" size={22} /></button>
                )}
                {v.replay && perms.create_clips && <button className="vbtn" title="Sauver les 30 dernières secondes en clip (Ctrl+Maj+K)" onClick={saveReplay}><Icon name="clip" size={22} /></button>}
                {perms.use_soundboard && <button className={'vbtn' + (board ? ' on' : '')} title="Soundboard" onClick={() => setBoard(!board)}><Icon name="volume" size={22} /></button>}
                <button className="vbtn leave" title="Quitter le vocal" onClick={() => void leaveVoice()}><Icon name="phoneoff" size={22} /></button>
              </>
            )}
          </div>
        </div>
        {chat && (
          <aside className="vchat">
            <ChatView server={server} channel={channel} me={me} members={members} onChanged={onChanged ?? (() => undefined)} compact />
          </aside>
        )}
      </div>

      {games && <Arcade channelId={channel.id} channelName={channel.name} meId={me.id} onClose={() => setGames(false)} />}
      {menu && <ContextMenu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} />}
      {report && <ReportModal name={report.name} onClose={() => setReport(null)} onSend={async (reason) => { try { await api.reportStream(report.userId, reason); setClipMsg('Signalement envoyé, merci') } catch (e) { setClipMsg(e instanceof Error ? e.message : 'Erreur') } }} />}
      {invite && <InviteVoiceModal server={server} channel={channel} me={me} members={members} inVoice={list.map((p) => p.userId)} onClose={() => setInvite(false)} />}
      {picker && <ScreenPicker onClose={() => setPicker(false)} onPick={async (id, name) => { await desktop()?.setSource(id); setStreamName(name); setPicker(false); void startScreen() }} />}
      {v.clip && (
        <div className="overlay">
          <div className="modal wide">
            <h3 style={{ marginTop: 0 }}>Ton clip</h3>
            <video className="msg-clip" style={{ maxWidth: '100%' }} src={v.clip.url} controls />
            <label>Légende (facultatif)</label>
            <input value={caption} maxLength={200} onChange={(e) => setCaption(e.target.value)} />
            <label>Envoyer dans</label>
            <select value={target || textChannels[0]?.id} onChange={(e) => setTarget(e.target.value)}>
              {textChannels.map((c) => <option key={c.id} value={c.id}># {c.name}</option>)}
            </select>
            {clipMsg && <div className="error">{clipMsg}</div>}
            <div className="row" style={{ marginTop: 14 }}>
              <button disabled={sending || !textChannels.length} onClick={async () => {
                setSending(true)
                try { await api.uploadClip(target || textChannels[0].id, v.clip!.blob, caption); setCaption(''); setClipMsg(null); discardClip() }
                catch (e) { setClipMsg(e instanceof Error ? e.message : 'Erreur') }
                setSending(false)
              }}>{sending ? 'Envoi…' : 'Envoyer'}</button>
              <a href={v.clip.url} download="clip.webm"><button type="button" className="ghost">Télécharger</button></a>
              <button type="button" className="danger" onClick={discardClip}>Jeter</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// Appels privés : fenêtre d'appel entrant + panneau d'appel dans la conversation.
import { useEffect, useRef, useState } from 'react'
import * as api from '../lib/api'
import Avatar from './Avatar'
import Icon from './Icon'
import { HeadsetIcon, MicIcon } from './AnimIcons'
import { acceptDmCall, declineDmCall, hangUp, useDmCall } from '../lib/dmcall'
import Arcade from './arcade/Arcade'
import { canShareScreen, stopScreen, toggleCamera, toggleDeafen, toggleMute, useVoice } from '../lib/voice'

export function IncomingCall({ onOpen }: { onOpen: (dmId: string) => void }) {
  const { incoming } = useDmCall()
  if (!incoming) return null
  const f = incoming.from
  return (
    <div className="dmcall-in" role="alertdialog" aria-label={`Appel de ${f.username}`}>
      <div className="dmcall-pulse"><Avatar url={f.avatar_url} name={f.username} size={64} frame={f.frame} /></div>
      <div className="dmcall-txt"><b>{api.displayName(f)}</b><span>t'appelle…</span></div>
      <div className="dmcall-btns">
        <button className="dmcall-ok" title="Répondre" onClick={() => { onOpen(incoming.dmId); void acceptDmCall(incoming.dmId) }}><Icon name="phone" size={22} /></button>
        <button className="dmcall-no" title="Refuser" onClick={() => void declineDmCall(incoming.dmId)}><Icon name="phoneoff" size={22} /></button>
      </div>
    </div>
  )
}

function Vid({ stream, mirror }: { stream: MediaStream; mirror?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const el = ref.current
    if (el && el.srcObject !== stream) { el.srcObject = stream; void el.play().catch(() => {}) }
  }, [stream])
  return <video ref={ref} className={'dmcall-vid' + (mirror ? ' mirror' : '')} autoPlay playsInline muted />
}

const fmtDur = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export function DmCallPanel({ dm, me, onScreen }: { dm: api.DmInfo; me: api.User; onScreen: () => void }) {
  const v = useVoice()
  const c = useDmCall()
  const [now, setNow] = useState(Date.now())
  const [games, setGames] = useState(false)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const mine = v.channelId === dm.id
  const ringing = c.ringing?.dmId === dm.id
  if (!mine && !ringing) return null
  const peerIn = v.participants.find((p) => p.userId === dm.peer.id)
  const active = Boolean(c.active && c.active.dmId === dm.id) || Boolean(peerIn && mine && !ringing)
  const status = active ? `En appel · ${fmtDur(now - (c.active?.since ?? now))}` : 'Ça sonne…'
  const peerShare = v.screens[dm.peer.id]
  const peerCam = peerIn?.camera ? v.streams[dm.peer.id] : null
  const tiles: { key: string; stream: MediaStream; mirror?: boolean }[] = []
  if (peerShare && peerIn?.screen) tiles.push({ key: 'ps', stream: peerShare })
  if (peerCam) tiles.push({ key: 'pc', stream: peerCam })
  if (v.localScreen) tiles.push({ key: 'ms', stream: v.localScreen })
  if (v.camera && v.localStream) tiles.push({ key: 'mc', stream: v.localStream, mirror: true })
  return (
    <div className="dmcall-panel">
      <div className="dmcall-people">
        <div className={'dmcall-who' + (v.speaking.includes(dm.peer.id) ? ' speaking' : '') + (active ? '' : ' ringing')}>
          <Avatar url={dm.peer.avatar_url} name={dm.peer.username} size={72} frame={dm.peer.frame} />
          <span className="ellipsis">{api.displayName(dm.peer)}</span>
          {peerIn?.muted && <span className="dmcall-flag" title="Micro coupé"><Icon name="micoff" size={14} /></span>}
        </div>
        <div className={'dmcall-who' + (v.speaking.includes(me.id) ? ' speaking' : '')}>
          <Avatar url={me.avatar_url} name={me.username} size={72} frame={me.frame} />
          <span className="ellipsis">Toi</span>
          {v.muted && <span className="dmcall-flag" title="Micro coupé"><Icon name="micoff" size={14} /></span>}
        </div>
      </div>
      <div className="dmcall-state"><span className={'dmcall-dot' + (active ? ' on' : '')} />{status}{v.error && <span className="dmcall-err"> · {v.error}</span>}</div>
      {tiles.length > 0 && <div className="dmcall-vids">{tiles.map((t) => <Vid key={t.key} stream={t.stream} mirror={t.mirror} />)}</div>}
      <div className="dmcall-ctl">
        <button className={'iconbtn' + (v.muted ? ' on' : '')} title={v.muted ? 'Réactiver le micro' : 'Couper le micro'} onClick={toggleMute}><MicIcon muted={v.muted} size={22} /></button>
        <button className={'iconbtn' + (v.deafened ? ' on' : '')} title={v.deafened ? 'Réactiver le son' : 'Couper le son'} onClick={toggleDeafen}><HeadsetIcon deafened={v.deafened} size={22} /></button>
        <button className={'iconbtn' + (v.camera ? ' on' : '')} title={v.camera ? 'Éteindre la caméra' : 'Allumer la caméra'} onClick={() => void toggleCamera()}><Icon name="camera" size={22} /></button>
        <button className={'iconbtn' + (v.screen ? ' on' : '')} title={v.screen ? 'Arrêter le partage' : 'Partager ton écran'} disabled={!canShareScreen() && !(window as unknown as { monappDesktop?: unknown }).monappDesktop} onClick={() => (v.screen ? stopScreen() : onScreen())}><Icon name="screen" size={22} /></button>
        <button className="iconbtn" title="Salle de jeux : jouer pendant l'appel" aria-label="Salle de jeux" onClick={() => setGames(true)}><Icon name="gamepad" size={22} /></button>
        <button className="dmcall-hang" title="Raccrocher" onClick={() => void hangUp()}><Icon name="phoneoff" size={22} /></button>
      </div>
      {games && <Arcade channelId={dm.id} channelName={dm.peer.username} meId={me.id} onClose={() => setGames(false)} />}
    </div>
  )
}
